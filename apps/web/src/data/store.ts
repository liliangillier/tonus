import {
  DEFAULT_SETTINGS,
  isEditable,
  todayInParis,
  type CheckItem,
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
      settings: meta?.value ?? { ...DEFAULT_SETTINGS, startDate: todayInParis(new Date()) },
      checkIns,
      weighings,
      pauses,
    };
  });
}

export function useSessions() {
  return useLiveQuery(() => db.sessions.toArray());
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
