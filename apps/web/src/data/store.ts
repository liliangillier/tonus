import {
  addDays,
  DEFAULT_SETTINGS,
  isEditable,
  todayInParis,
  validatePause,
  type CheckItem,
  type CompletedSession,
  type CoreInput,
  type LocalDate,
  type PauseError,
  type Settings,
} from '@tonus/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_REMINDERS, type MetaRow, type Reminders } from './db';

/** Stored settings completed with the defaults of fields added since they were written. */
function readSettings(row: MetaRow | undefined): Settings {
  return row?.key === 'settings'
    ? { ...DEFAULT_SETTINGS, ...row.value }
    : { ...DEFAULT_SETTINGS, startDate: todayInParis(new Date()) };
}

/** Everything the rules need, kept up to date with the database. Undefined while loading. */
export function useCoreInput(): CoreInput | undefined {
  return useLiveQuery(async () => {
    const [meta, checkIns, weighings, pauses] = await Promise.all([
      db.meta.get('settings'),
      db.checkIns.toArray(),
      db.weighings.toArray(),
      db.pauses.toArray(),
    ]);
    return { settings: readSettings(meta), checkIns, weighings, pauses };
  });
}

/** Changes the settings from their current stored value. */
export async function updateSettings(change: (settings: Settings) => Settings) {
  await db.transaction('rw', db.meta, async () => {
    const settings = readSettings(await db.meta.get('settings'));
    await db.meta.put({ key: 'settings', value: change(settings) });
  });
}

export function useReminders(): Reminders | undefined {
  return useLiveQuery(async () => {
    const row = await db.meta.get('reminders');
    return row?.key === 'reminders' ? row.value : DEFAULT_REMINDERS;
  });
}

export async function saveReminders(reminders: Reminders) {
  await db.meta.put({ key: 'reminders', value: reminders });
}

/** Starts a pause today for `days` days. Returns why it was refused, or null. */
export async function startPause(days: number, now = new Date()): Promise<PauseError | null> {
  const today = todayInParis(now);
  const candidate = { start: today, end: addDays(today, days - 1) };
  return db.transaction('rw', db.pauses, db.meta, async () => {
    const [pauses, settings] = await Promise.all([
      db.pauses.toArray(),
      db.meta.get('settings').then(readSettings),
    ]);
    const error = validatePause(candidate, pauses, settings.pauseDaysPerYear, now);
    if (error) return error;
    await db.pauses.add(candidate);
    return null;
  });
}

/**
 * Ends the current pause: today is active again. Days already paused stay paused, so a
 * resumed pause never changes a day whose outcome is known.
 */
export async function endPause(now = new Date()) {
  const today = todayInParis(now);
  await db.transaction('rw', db.pauses, async () => {
    const current = (await db.pauses.toArray()).find((p) => p.start <= today && today <= p.end);
    if (current?.id === undefined) return;
    if (current.start >= today) await db.pauses.delete(current.id);
    else await db.pauses.update(current.id, { end: addDays(today, -1) });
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
