import { isoWeekday, parisDateTime, type Instant, type IsoWeekday } from '@tonus/core';

/** Reminder preferences, as set on the phone. Times are "HH:MM", Paris time. */
export interface ReminderPrefs {
  evening: { enabled: boolean; time: string };
  weighIn: { enabled: boolean; time: string };
  weighInDay: IsoWeekday;
}

export type ReminderKind = 'evening' | 'weighIn';

export const DEFAULT_REMINDERS: ReminderPrefs = {
  evening: { enabled: true, time: '21:00' },
  weighIn: { enabled: true, time: '07:30' },
  weighInDay: 1,
};

/** After a restart, a reminder missed by more than this is skipped rather than sent late. */
export const LATE_LIMIT_MINUTES = 120;

export const MESSAGES: Record<ReminderKind, { title: string; body: string }> = {
  evening: { title: 'Tonus', body: 'As-tu pointé ta journée ? 30 secondes suffisent.' },
  weighIn: { title: 'Tonus', body: 'C’est le jour de la pesée : le matin à jeun.' },
};

const toMinutes = (time: string) => {
  const [h = '0', m = '0'] = time.split(':');
  return Number(h) * 60 + Number(m);
};

/**
 * The reminders to send at `now`: enabled, their time reached today (Paris), not sent yet
 * today. `lastSent` holds, per kind, the Paris day it was last sent.
 */
export function dueReminders(
  prefs: ReminderPrefs,
  lastSent: Partial<Record<ReminderKind, string>>,
  now: Instant,
): ReminderKind[] {
  const { date, minutes } = parisDateTime(now);
  const due: ReminderKind[] = [];
  for (const kind of ['evening', 'weighIn'] as const) {
    const { enabled, time } = prefs[kind];
    if (!enabled || lastSent[kind] === date) continue;
    if (kind === 'weighIn' && isoWeekday(date) !== prefs.weighInDay) continue;
    const late = minutes - toMinutes(time);
    if (late >= 0 && late <= LATE_LIMIT_MINUTES) due.push(kind);
  }
  return due;
}
