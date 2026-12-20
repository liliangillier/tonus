/**
 * Catch-up window: a day can be ticked until noon the next day (Paris time), and its
 * outcome (streak, joker) is only settled then. A week is settled with its Sunday.
 */
import { addDays, parisDateTime, toEpochMs } from './dates';
import type { CheckIn, CheckItem, Instant, LocalDate } from './types';

/** Noon, in minutes after local midnight. */
export const CATCH_UP_DEADLINE_MINUTES = 12 * 60;

export function isEditable(date: LocalDate, now: Instant): boolean {
  return editableDays(now).includes(date);
}

/** Days that can still be ticked, oldest first. */
export function editableDays(now: Instant): LocalDate[] {
  const { date: today, minutes } = parisDateTime(now);
  return minutes < CATCH_UP_DEADLINE_MINUTES ? [addDays(today, -1), today] : [today];
}

/** Last day whose outcome is final. */
export function lastSettledDay(now: Instant): LocalDate {
  const { date: today, minutes } = parisDateTime(now);
  return addDays(today, minutes < CATCH_UP_DEADLINE_MINUTES ? -2 : -1);
}

/** Whether a record made at `recordedAt` for `date` falls inside that day's catch-up window. */
export function isRecordedInTime(date: LocalDate, recordedAt: Instant): boolean {
  const recorded = parisDateTime(recordedAt);
  if (recorded.date === date) return true;
  return recorded.date === addDays(date, 1) && recorded.minutes < CATCH_UP_DEADLINE_MINUTES;
}

export interface CheckInIndex {
  isChecked(date: LocalDate, item: CheckItem): boolean;
  /** Days on which `item` ends up ticked, in chronological order. */
  datesChecked(item: CheckItem): LocalDate[];
}

/** Resolves raw records: per day and item, the latest record made in time wins. */
export function indexCheckIns(checkIns: readonly CheckIn[]): CheckInIndex {
  const latest = new Map<
    string,
    { at: number; value: boolean; date: LocalDate; item: CheckItem }
  >();
  for (const checkIn of checkIns) {
    if (!isRecordedInTime(checkIn.date, checkIn.recordedAt)) continue;
    const key = `${checkIn.date}|${checkIn.item}`;
    const at = toEpochMs(checkIn.recordedAt);
    const previous = latest.get(key);
    if (!previous || at >= previous.at) {
      latest.set(key, { at, value: checkIn.value, date: checkIn.date, item: checkIn.item });
    }
  }

  const byItem = new Map<CheckItem, LocalDate[]>();
  for (const entry of latest.values()) {
    if (!entry.value) continue;
    const dates = byItem.get(entry.item) ?? [];
    dates.push(entry.date);
    byItem.set(entry.item, dates);
  }
  for (const dates of byItem.values()) dates.sort();

  return {
    isChecked: (date, item) => latest.get(`${date}|${item}`)?.value === true,
    datesChecked: (item) => [...(byItem.get(item) ?? [])],
  };
}
