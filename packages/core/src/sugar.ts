/**
 * Sugar jokers: a few per week (2 by default), reset on Monday, never carried over.
 * A declared sugar joker validates "no sugar" for its day, never "no snack".
 */
import { indexCheckIns, type CheckInIndex } from './catchup';
import { startOfWeek } from './dates';
import { thresholdsOn } from './thresholds';
import type { CoreInput, LocalDate } from './types';

/** Days whose declared sugar joker is within the weekly allowance (first ones of the week). */
export function validSugarJokerDays(
  index: CheckInIndex,
  perWeek: (weekStart: LocalDate) => number,
): Set<LocalDate> {
  const valid = new Set<LocalDate>();
  const usedByWeek = new Map<LocalDate, number>();
  for (const day of index.datesChecked('sugarJoker')) {
    const week = startOfWeek(day);
    const used = usedByWeek.get(week) ?? 0;
    usedByWeek.set(week, used + 1);
    if (used < perWeek(week)) valid.add(day);
  }
  return valid;
}

export function sugarJokersUsedInWeek(index: CheckInIndex, date: LocalDate): number {
  const week = startOfWeek(date);
  return index.datesChecked('sugarJoker').filter((day) => startOfWeek(day) === week).length;
}

/** Sugar jokers still available in the week containing `date`. */
export function sugarJokersLeft(input: CoreInput, date: LocalDate): number {
  const used = sugarJokersUsedInWeek(indexCheckIns(input.checkIns), date);
  return Math.max(0, thresholdsOn(input.settings, startOfWeek(date)).sugarJokersPerWeek - used);
}
