import { computeStreaks, DEFAULT_SETTINGS } from '@tonus/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportBackup } from '../data/backup';
import { db } from '../data/db';
import { readCoreInput } from './test-snapshot';
import {
  fetchServerBackup,
  getBackupKey,
  restoreServerBackup,
  runAutoBackup,
  setPassphrase,
} from './auto';
import { decryptBackup, DecryptError, encryptBackup, type EncryptedBackup } from './crypto';

// Few PBKDF2 iterations: the tests check the format, not the strength.
const ITERATIONS = 1000;
const PHRASE = 'cheval agrafe batterie correcte';

/** A fake server: keeps what is posted to /api/backups, serves it back. */
function fakeServer() {
  const stored = new Map<string, EncryptedBackup>();
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/backups' && init?.method === 'POST') {
      stored.set('2027-01-13', JSON.parse(String(init.body)) as EncryptedBackup);
      return new Response(JSON.stringify({ date: '2027-01-13', savedAt: 0, size: 1 }));
    }
    const match = /^\/api\/backups\/(.+)$/.exec(url);
    const envelope = match ? stored.get(match[1]!) : undefined;
    if (envelope) return new Response(JSON.stringify(envelope));
    return new Response(JSON.stringify({ error: 'Sauvegarde introuvable' }), { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { stored, fetchMock };
}

async function seed() {
  await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate: '2027-01-04' } });
  for (let d = 4; d <= 12; d++) {
    const date = `2027-01-${String(d).padStart(2, '0')}`;
    for (const item of ['vegLunch', 'vegDinner', 'noSnack'] as const) {
      await db.checkIns.add({ date, item, value: true, recordedAt: `${date}T19:00:00.000Z` });
    }
  }
  await db.checkIns.add({
    date: '2027-01-06',
    item: 'core',
    value: true,
    recordedAt: '2027-01-06T18:00:00.000Z',
  });
  await db.weighings.add({
    date: '2027-01-11',
    weightKg: 78.4,
    waistCm: 88,
    source: 'manual',
    recordedAt: '2027-01-11T06:30:00.000Z',
  });
  await db.pauses.add({ start: '2027-02-01', end: '2027-02-03' });
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('chiffrement', () => {
  it('aller-retour, et rien de lisible dans l’enveloppe', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    const backup = await exportBackup();
    const envelope = await encryptBackup(backup, (await getBackupKey())!);
    expect(envelope.kdf).toMatchObject({ name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS });
    expect(JSON.stringify(envelope)).not.toMatch(/vegLunch|78\.4|weighings/);
    // Same alphabet as the server checks.
    for (const field of [envelope.iv, envelope.data, envelope.kdf.salt])
      expect(field).toMatch(/^[A-Za-z0-9+/_=-]+$/);

    const { text } = await decryptBackup(envelope, PHRASE);
    expect(JSON.parse(text)).toEqual(backup);
  });

  it('refuse une mauvaise phrase', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    const envelope = await encryptBackup(await exportBackup(), (await getBackupKey())!);
    await expect(decryptBackup(envelope, 'une autre phrase')).rejects.toBeInstanceOf(DecryptError);
  });

  it('la clé gardée sur le téléphone ne peut pas être lue', async () => {
    await setPassphrase(PHRASE, ITERATIONS);
    const { key } = (await getBackupKey())!;
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
  });
});

describe('sauvegarde automatique', () => {
  it('rien sans phrase secrète', async () => {
    await seed();
    const { fetchMock } = fakeServer();
    expect(await runAutoBackup()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envoie, puis seulement quand les données changent ou au bout d’un jour', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    const { fetchMock } = fakeServer();
    const t0 = new Date('2027-01-13T19:00:00Z');
    expect(await runAutoBackup(t0)).toBe(true);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/backups');

    expect(await runAutoBackup(new Date('2027-01-13T19:02:00Z'))).toBe(false);
    await db.checkIns.add({
      date: '2027-01-13',
      item: 'noSugar',
      value: true,
      recordedAt: '2027-01-13T19:03:00.000Z',
    });
    expect(await runAutoBackup(new Date('2027-01-13T19:04:00Z'))).toBe(true);
    expect(await runAutoBackup(new Date('2027-01-14T16:00:00Z'))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('serveur injoignable : l’échec remonte et le prochain essai renverra', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 502 })),
    );
    await expect(runAutoBackup()).rejects.toThrow();
    const { fetchMock } = fakeServer();
    expect(await runAutoBackup()).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe('restauration', () => {
  it('effacer les données du navigateur puis restaurer redonne exactement les mêmes séries', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    fakeServer();
    await runAutoBackup(new Date('2027-01-13T19:00:00Z'));
    const now = '2027-01-13T19:00:00Z';
    const before = computeStreaks(await readCoreInput(), now);
    const exportBefore = await exportBackup(new Date(now));

    // "Effacer les données" dans Chrome : tout IndexedDB disparaît, clé comprise.
    await db.delete();
    await db.open();
    expect(await getBackupKey()).toBeUndefined();

    const { backup, key } = await fetchServerBackup('2027-01-13', PHRASE);
    await restoreServerBackup(backup, key);

    expect(computeStreaks(await readCoreInput(), now)).toEqual(before);
    expect(await exportBackup(new Date(now))).toEqual(exportBefore);
    // The key comes back too: the backups go on without asking the phrase again.
    expect(await getBackupKey()).toBeDefined();
  });

  it('mauvaise phrase : rien ne change sur le téléphone', async () => {
    await seed();
    await setPassphrase(PHRASE, ITERATIONS);
    fakeServer();
    await runAutoBackup();
    await db.checkIns.clear();
    await expect(fetchServerBackup('2027-01-13', 'pas la bonne')).rejects.toThrow(
      'Phrase secrète incorrecte.',
    );
    expect(await db.checkIns.count()).toBe(0);
  });
});
