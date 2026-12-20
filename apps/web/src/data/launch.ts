import { addDays, todayInParis, upcomingThresholds, type LocalDate } from '@tonus/core';
import { db } from './db';

/**
 * The real start. Before it, the app runs "à blanc" (rodage, 28–31 December): on the first
 * launch from this day on, the test check-ins and pauses are erased and tracking starts
 * here. Settings tuned during the rodage are kept, pending threshold changes applied.
 * Weigh-ins and training sessions are real measurements: they are kept too.
 */
export const LAUNCH_DATE: LocalDate = '2027-01-01';

export const isRodage = (today: LocalDate) => today < LAUNCH_DATE;

/** Runs the launch reset if it is due. Idempotent. Returns whether anything was reset. */
export async function applyLaunchReset(now = new Date()): Promise<boolean> {
  if (isRodage(todayInParis(now))) return false;
  return db.transaction('rw', [db.meta, db.checkIns, db.pauses], async () => {
    const row = await db.meta.get('settings');
    if (row?.key !== 'settings' || row.value.startDate >= LAUNCH_DATE) return false;
    const settings = row.value;

    await db.checkIns.where('date').below(LAUNCH_DATE).delete();
    for (const pause of await db.pauses.toArray()) {
      if (pause.id === undefined || pause.start >= LAUNCH_DATE) continue;
      if (pause.end < LAUNCH_DATE) await db.pauses.delete(pause.id);
      // A pause running over New Year's Eve keeps its 2027 part.
      else await db.pauses.update(pause.id, { start: LAUNCH_DATE });
    }
    await db.meta.put({
      key: 'settings',
      value: {
        ...settings,
        ...upcomingThresholds(settings),
        startDate: LAUNCH_DATE,
        thresholdChanges: [],
      },
    });
    return true;
  });
}

/** Last rodage day, for the banner: "jusqu’au 31 décembre". */
export const LAST_RODAGE_DAY = addDays(LAUNCH_DATE, -1);
