import { computeStreaks, DEFAULT_SETTINGS, weekProgress, type Settings } from '@tonus/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { readCoreInput } from '../backup/test-snapshot';
import { db } from './db';
import { applyLaunchReset, LAUNCH_DATE } from './launch';

const RODAGE_START = '2026-12-28';

async function settings(): Promise<Settings> {
  const row = await db.meta.get('settings');
  if (row?.key !== 'settings') throw new Error('no settings');
  return row.value;
}

async function seedRodage() {
  await db.meta.put({
    key: 'settings',
    value: {
      ...DEFAULT_SETTINGS,
      startDate: RODAGE_START,
      coreDays: [2, 4, 6],
      // Changed on 30 December: would start on Monday 4 January.
      thresholdChanges: [
        { from: '2027-01-04', vegMealsPerDay: 1, coreSessionsPerWeek: 3, sugarJokersPerWeek: 2 },
      ],
    },
  });
  for (const date of ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']) {
    for (const item of [
      'vegLunch',
      'vegDinner',
      'noSnack',
      'noSugar',
      'core',
      'sugarJoker',
    ] as const)
      await db.checkIns.add({ date, item, value: true, recordedAt: `${date}T19:00:00.000Z` });
  }
  await db.weighings.add({
    date: '2026-12-28',
    weightKg: 80,
    waistCm: 90,
    source: 'manual',
    recordedAt: '2026-12-28T06:30:00.000Z',
  });
  await db.sessions.add({
    date: '2026-12-29',
    completedAt: '2026-12-29T18:00:00.000Z',
    session: 'A',
    exercises: [{ exerciseId: 'plank', format: 'hold', target: 30, results: ['success'] }],
  });
  await db.pauses.add({ start: '2026-12-29', end: '2026-12-29' });
  await db.pauses.add({ start: '2026-12-31', end: '2027-01-02' });
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('remise à zéro du 1er janvier', () => {
  it('rien avant le 1er janvier', async () => {
    await seedRodage();
    expect(await applyLaunchReset(new Date('2026-12-31T22:59:00Z'))).toBe(false); // 23:59 à Paris
    expect((await settings()).startDate).toBe(RODAGE_START);
    expect(await db.checkIns.count()).toBe(24);
  });

  it('à minuit à Paris : départ le 1er, pointages et pauses de test effacés', async () => {
    await seedRodage();
    expect(await applyLaunchReset(new Date('2026-12-31T23:00:00Z'))).toBe(true);
    const s = await settings();
    expect(s.startDate).toBe(LAUNCH_DATE);
    expect(await db.checkIns.count()).toBe(0);
    expect(await db.pauses.toArray()).toMatchObject([{ start: '2027-01-01', end: '2027-01-02' }]);
  });

  it('garde les réglages du rodage, seuils en attente appliqués tout de suite', async () => {
    await seedRodage();
    await applyLaunchReset(new Date('2027-01-01T08:00:00Z'));
    const s = await settings();
    expect(s.coreDays).toEqual([2, 4, 6]);
    expect(s.vegMealsPerDay).toBe(1);
    expect(s.thresholdChanges).toEqual([]);
  });

  it('garde les pesées et les séances', async () => {
    await seedRodage();
    await applyLaunchReset(new Date('2027-01-01T08:00:00Z'));
    expect(await db.weighings.count()).toBe(1);
    expect(await db.sessions.count()).toBe(1);
  });

  it('séries, jokers et semaine du 28 décembre repartent de zéro', async () => {
    await seedRodage();
    await applyLaunchReset(new Date('2027-01-01T08:00:00Z'));
    const input = await readCoreInput();
    const state = computeStreaks(input, '2027-01-02T12:00:00Z');
    expect(state.jokers).toBe(0);
    expect(Object.values(state.habits).every((h) => h.current === 0 && h.record === 0)).toBe(true);
    // Semaine du lundi 28 déc. au dim. 3 janv. : les jokers sucrés et le gainage de
    // décembre ne comptent plus.
    const week = weekProgress(input, '2027-01-01');
    expect(week.sugarJokersLeft).toBe(2);
    expect(week.core.done).toBe(0);
  });

  it('une seule fois, même si l’app est rouverte', async () => {
    await seedRodage();
    await applyLaunchReset(new Date('2027-01-01T08:00:00Z'));
    await db.checkIns.add({
      date: '2027-01-01',
      item: 'noSnack',
      value: true,
      recordedAt: '2027-01-01T09:00:00.000Z',
    });
    expect(await applyLaunchReset(new Date('2027-01-01T10:00:00Z'))).toBe(false);
    expect(await db.checkIns.count()).toBe(1);
  });

  it('une app installée après le 1er janvier n’est pas touchée', async () => {
    await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate: '2027-01-05' } });
    await db.checkIns.add({
      date: '2027-01-05',
      item: 'noSnack',
      value: true,
      recordedAt: '2027-01-05T09:00:00.000Z',
    });
    expect(await applyLaunchReset(new Date('2027-01-06T08:00:00Z'))).toBe(false);
    expect(await db.checkIns.count()).toBe(1);
  });
});
