import {
  DEFAULT_SETTINGS,
  isEditable,
  todayInParis,
  type CheckItem,
  type CompletedSession,
  type CoreInput,
  type LocalDate,
} from '@tonus/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';

/** Everything the rules need, kept up to date with the database. Undefined while loading. */
export function useCoreInput(): CoreInput | undefined {
  return useLiveQuery(async () => {
    const [meta, checkIns, weighings, pauses] = await Promise.all([
      db.meta.get('settings'),
      db.checkIns.toArray(),
      db.weighings.toArray(),
      db.pauses.toArray(),
    ]);
    return {
      settings:
        meta?.key === 'settings'
          ? meta.value
          : { ...DEFAULT_SETTINGS, startDate: todayInParis(new Date()) },
      checkIns,
      weighings,
      pauses,
    };
  });
}

export function useSessions() {
  return useLiveQuery(() => db.sessions.toArray());
}

export function useTrainingStart(): Record<string, number> | undefined {
  return useLiveQuery(async () => {
    const row = await db.meta.get('trainingStart');
    return row?.key === 'trainingStart' ? row.value : {};
  });
}

export async function saveTrainingStart(values: Record<string, number>) {
  await db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get('trainingStart');
    const current = row?.key === 'trainingStart' ? row.value : {};
    await db.meta.put({ key: 'trainingStart', value: { ...current, ...values } });
  });
}

export interface WeighingValues {
  weightKg: number;
  waistCm: number;
  fatPct?: number;
}

/**
 * Records the weigh-in of a day (one per day: a new entry replaces the day's values).
 * Refused once the day is closed, like the check boxes.
 */
export async function saveWeighing(date: LocalDate, values: WeighingValues, now = new Date()) {
  if (!isEditable(date, now)) return false;
  await db.transaction('rw', db.weighings, async () => {
    const existing = await db.weighings.where('date').equals(date).first();
    const row = {
      date,
      weightKg: values.weightKg,
      waistCm: values.waistCm,
      ...(values.fatPct !== undefined && { fatPct: values.fatPct }),
      source: 'manual' as const,
      recordedAt: now.toISOString(),
    };
    if (existing?.id !== undefined) await db.weighings.put({ ...row, id: existing.id });
    else await db.weighings.add(row);
  });
  return true;
}

/** Saves a finished session and ticks the day's core box, as the session promised. */
export async function saveCompletedSession(session: CompletedSession, now = new Date()) {
  await db.sessions.add({ ...session, completedAt: now.toISOString() });
  await setCheck(session.date, 'core', true, now);
}

/**
 * Ticks or unticks a box. Refused once the day is closed (the rules would ignore it anyway).
 * Returns whether the record was written.
 */
export async function setCheck(date: LocalDate, item: CheckItem, value: boolean, now = new Date()) {
  if (!isEditable(date, now)) return false;
  await db.checkIns.add({ date, item, value, recordedAt: now.toISOString() });
  return true;
}
