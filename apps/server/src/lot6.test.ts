import type { FastifyInstance } from 'fastify';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { hashPassword } from './auth/password';
import { RETENTION_DAYS } from './backups';
import { loadConfig } from './config';
import { openDb } from './db';
import { dueReminders, DEFAULT_REMINDERS, type ReminderPrefs } from './push/reminders';
import { runReminders } from './push/scheduler';
import type { PushPayload, PushSender, SendResult } from './push/sender';
import { createPushStore } from './push/store';
import { SESSION_COOKIE } from './routes/auth';

const ORIGIN = 'https://tonus.example.fr';
const PASSWORD = 'correct horse battery staple';
const VAPID = {
  VAPID_PUBLIC_KEY: 'B' + 'A'.repeat(86),
  VAPID_PRIVATE_KEY: 'k'.repeat(43),
  VAPID_SUBJECT: 'mailto:moi@example.fr',
};
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

let app: FastifyInstance;
afterEach(async () => {
  await app?.close();
});

/** A clock the tests move by hand. */
function clock(iso: string) {
  let t = Date.parse(iso);
  return {
    now: () => t,
    set: (next: string) => {
      t = Date.parse(next);
    },
  };
}

function fakeSender(results: SendResult[] = []) {
  const sent: { endpoint: string; payload: PushPayload }[] = [];
  const send: PushSender = async (subscription, payload) => {
    sent.push({ endpoint: subscription.endpoint, payload });
    return results.shift() ?? 'sent';
  };
  return { sent, send };
}

async function start(
  options: { env?: Record<string, string>; now?: () => number; send?: PushSender } = {},
) {
  const dataDir = mkdtempSync(join(tmpdir(), 'tonus-data-'));
  const config = loadConfig({
    APP_ORIGIN: ORIGIN,
    SESSION_SECRET: 's'.repeat(40),
    APP_PASSWORD_HASH: passwordHash,
    DATA_DIR: dataDir,
    ...options.env,
  });
  app = await buildApp({
    config,
    db: openDb(':memory:'),
    ...(options.now && { now: options.now }),
    ...(options.send && { pushSender: options.send }),
  });
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/password',
    headers: { origin: ORIGIN },
    payload: { password: PASSWORD },
  });
  const cookie = res.cookies.find((c) => c.name === SESSION_COOKIE)!.value;
  const call = (method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: method === 'POST' ? { origin: ORIGIN } : {},
      cookies: { [SESSION_COOKIE]: cookie },
      ...(payload !== undefined && { payload: payload as object }),
    });
  return { call, backupDir: join(dataDir, 'backups') };
}

const envelope = (data = 'AAAA') => ({
  format: 'tonus-backup-encrypted',
  version: 1,
  kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: 'c2FsdHNhbHRzYWx0c2FsdA' },
  iv: 'aXZpdml2aXZpdml2',
  data,
});

describe('sauvegardes', () => {
  it('exigent une session', async () => {
    await start();
    const res = await app.inject({ url: '/api/backups' });
    expect(res.statusCode).toBe(401);
  });

  it('une par jour : la dernière du jour remplace la précédente', async () => {
    const time = clock('2027-01-12T20:00:00Z');
    const { call, backupDir } = await start({ now: time.now });
    expect((await call('POST', '/api/backups', envelope('AAAA'))).json()).toMatchObject({
      date: '2027-01-12',
    });
    await call('POST', '/api/backups', envelope('BBBB'));
    time.set('2027-01-12T23:30:00Z'); // 00:30 à Paris : déjà le 13
    await call('POST', '/api/backups', envelope('CCCC'));

    const list = (await call('GET', '/api/backups')).json().backups;
    expect(list.map((b: { date: string }) => b.date)).toEqual(['2027-01-13', '2027-01-12']);
    expect((await call('GET', '/api/backups/2027-01-12')).json().data).toBe('BBBB');
    expect(readdirSync(backupDir).sort()).toEqual(['2027-01-12.json', '2027-01-13.json']);
  });

  it(`gardent ${RETENTION_DAYS} jours`, async () => {
    const time = clock('2027-01-01T10:00:00Z');
    const { call } = await start({ now: time.now });
    for (let day = 1; day <= 31; day++) {
      time.set(`2027-01-${String(day).padStart(2, '0')}T10:00:00Z`);
      await call('POST', '/api/backups', envelope());
    }
    const list = (await call('GET', '/api/backups')).json().backups;
    expect(list).toHaveLength(RETENTION_DAYS);
    expect(list.at(-1).date).toBe('2027-01-02');
  });

  it('refusent tout ce qui n’est pas une enveloppe chiffrée', async () => {
    const { call, backupDir } = await start();
    const plain = { format: 'tonus-backup', version: 1, checkIns: [] };
    expect((await call('POST', '/api/backups', plain)).statusCode).toBe(400);
    expect((await call('POST', '/api/backups', envelope('pas du base64 !'))).statusCode).toBe(400);
    expect(readdirSync(backupDir)).toEqual([]);
  });

  it('ne stockent pas de champ en plus de l’enveloppe', async () => {
    const { call } = await start({ now: clock('2027-01-12T20:00:00Z').now });
    await call('POST', '/api/backups', { ...envelope(), extra: 'en clair' });
    expect((await call('GET', '/api/backups/2027-01-12')).body).not.toContain('en clair');
  });

  it('ne lisent que des noms de jour', async () => {
    const { call } = await start();
    expect((await call('GET', '/api/backups/..%2F..%2Fapp.db')).statusCode).toBe(404);
    expect((await call('GET', '/api/backups/2027-01-01')).statusCode).toBe(404);
  });

  it('acceptent une sauvegarde de plusieurs Mo', async () => {
    const { call } = await start();
    const res = await call('POST', '/api/backups', envelope('A'.repeat(3 * 1024 * 1024)));
    expect(res.statusCode).toBe(200);
  });
});

describe('rappels : quand partent-ils', () => {
  const prefs: ReminderPrefs = DEFAULT_REMINDERS;
  // Mercredi 13 janvier 2027 ; 20:00Z = 21:00 à Paris.
  it('le soir à l’heure dite, une seule fois par jour', () => {
    expect(dueReminders(prefs, {}, '2027-01-13T19:59:00Z')).toEqual([]);
    expect(dueReminders(prefs, {}, '2027-01-13T20:00:00Z')).toEqual(['evening']);
    expect(dueReminders(prefs, { evening: '2027-01-13' }, '2027-01-13T20:05:00Z')).toEqual([]);
    expect(dueReminders(prefs, { evening: '2027-01-13' }, '2027-01-14T20:00:00Z')).toEqual([
      'evening',
    ]);
  });

  it('pas après plus de 2 h de retard (serveur redémarré tard)', () => {
    expect(dueReminders(prefs, {}, '2027-01-13T22:00:00Z')).toEqual(['evening']);
    expect(dueReminders(prefs, {}, '2027-01-13T22:01:00Z')).toEqual([]);
  });

  it('la pesée seulement le jour choisi', () => {
    // Lundi 18 janvier, 07:30 à Paris = 06:30Z.
    expect(dueReminders(prefs, {}, '2027-01-18T06:30:00Z')).toEqual(['weighIn']);
    expect(dueReminders(prefs, {}, '2027-01-19T06:30:00Z')).toEqual([]);
    expect(dueReminders({ ...prefs, weighInDay: 2 }, {}, '2027-01-19T06:30:00Z')).toEqual([
      'weighIn',
    ]);
  });

  it('un rappel coupé ne part pas', () => {
    const off = { ...prefs, evening: { enabled: false, time: '21:00' } };
    expect(dueReminders(off, {}, '2027-01-13T20:00:00Z')).toEqual([]);
  });

  it('heure d’été : 21 h reste 21 h à Paris', () => {
    // 1er juillet : 21:00 à Paris = 19:00Z.
    expect(dueReminders(prefs, {}, '2027-07-01T18:59:00Z')).toEqual([]);
    expect(dueReminders(prefs, {}, '2027-07-01T19:00:00Z')).toEqual(['evening']);
  });
});

describe('rappels : envoi', () => {
  const subscription = (n: number) => ({
    endpoint: `https://push.example.com/${n}`,
    keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) },
  });

  it('envoie à chaque appareil, oublie ceux qui ont disparu, ne double jamais', async () => {
    const db = openDb(':memory:');
    const store = createPushStore(db, () => 0);
    store.subscribe(subscription(1));
    store.subscribe(subscription(2));
    const { sent, send } = fakeSender(['sent', 'gone']);

    expect(await runReminders(store, send, Date.parse('2027-01-13T20:00:30Z'))).toEqual([
      'evening',
    ]);
    expect(sent).toHaveLength(2);
    expect(sent[0]!.payload).toMatchObject({
      tag: 'evening',
      body: expect.stringContaining('pointé'),
    });
    expect(store.subscriptions().map((s) => s.endpoint)).toEqual(['https://push.example.com/1']);

    expect(await runReminders(store, send, Date.parse('2027-01-13T20:01:00Z'))).toEqual([]);
    expect(sent).toHaveLength(2);
  });

  it('les messages ne contiennent aucune donnée de santé', async () => {
    const db = openDb(':memory:');
    const store = createPushStore(db, () => 0);
    store.subscribe(subscription(1));
    const { sent, send } = fakeSender();
    await runReminders(store, send, Date.parse('2027-01-18T06:30:00Z'));
    expect(JSON.stringify(sent)).not.toMatch(/kg|cm|\d+[,.]\d/);
  });
});

describe('rappels : routes', () => {
  it('clé publique, abonnement, préférences, test', async () => {
    const { sent, send } = fakeSender();
    const { call } = await start({ env: VAPID, send });
    expect((await call('GET', '/api/push/key')).json()).toEqual({
      publicKey: VAPID.VAPID_PUBLIC_KEY,
    });
    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'BNc' + 'x'.repeat(84), auth: 'y'.repeat(22) },
      expirationTime: null,
    };
    expect((await call('POST', '/api/push/subscribe', sub)).statusCode).toBe(200);

    const prefs = {
      evening: { enabled: false, time: '20:30' },
      weighIn: { enabled: true, time: '07:00' },
      weighInDay: 7,
    };
    expect((await call('POST', '/api/reminders', prefs)).json()).toEqual(prefs);
    expect((await call('GET', '/api/reminders')).json()).toEqual(prefs);
    expect((await call('POST', '/api/reminders', { ...prefs, weighInDay: 8 })).statusCode).toBe(
      400,
    );
    expect(
      (
        await call('POST', '/api/reminders', {
          ...prefs,
          evening: { enabled: true, time: '25:00' },
        })
      ).statusCode,
    ).toBe(400);

    expect((await call('POST', '/api/push/test')).json()).toEqual({ sent: 1 });
    expect(sent[0]!.endpoint).toBe(sub.endpoint);

    await call('POST', '/api/push/unsubscribe', { endpoint: sub.endpoint });
    expect((await call('POST', '/api/push/test')).json()).toEqual({ sent: 0 });
  });

  it('refuse un abonnement qui ne pointe pas vers un service https', async () => {
    const { call } = await start({ env: VAPID, send: fakeSender().send });
    const res = await call('POST', '/api/push/subscribe', {
      endpoint: 'http://127.0.0.1:8080/admin',
      keys: { p256dh: 'p', auth: 'a' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('sans clés VAPID : le serveur démarre, les notifications sont indisponibles', async () => {
    const { call } = await start();
    expect((await call('GET', '/api/push/key')).statusCode).toBe(503);
    expect((await call('POST', '/api/push/test')).statusCode).toBe(503);
  });
});

describe('configuration VAPID', () => {
  const base = { APP_ORIGIN: ORIGIN, SESSION_SECRET: 's'.repeat(40) };
  it('les deux clés vont ensemble, avec un contact', () => {
    const env = { ...base, APP_PASSWORD_HASH: passwordHash };
    expect(() => loadConfig({ ...env, VAPID_PUBLIC_KEY: VAPID.VAPID_PUBLIC_KEY })).toThrow(
      'vont ensemble',
    );
    expect(() => loadConfig({ ...env, ...VAPID, VAPID_SUBJECT: 'mailto:<ton-email>' })).toThrow(
      'VAPID_SUBJECT',
    );
    expect(loadConfig({ ...env, ...VAPID }).vapid).toEqual({
      publicKey: VAPID.VAPID_PUBLIC_KEY,
      privateKey: VAPID.VAPID_PRIVATE_KEY,
      subject: VAPID.VAPID_SUBJECT,
    });
  });
});
