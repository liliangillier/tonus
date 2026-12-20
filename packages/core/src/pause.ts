/**
 * Pause mode: streaks are frozen and no joker is spent. A yearly allowance of days
 * (14 by default), reset on 1 January; each day counts against its own calendar year.
 */
import { editableDays } from './catchup';
import { eachDay, yearOf } from './dates';
import type { Instant, LocalDate, Pause } from './types';

function pausedDays(pauses: readonly Pause[]): LocalDate[] {
  const days = new Set<LocalDate>();
  for (const pause of pauses) for (const day of eachDay(pause.start, pause.end)) days.add(day);
  return [...days].sort();
}

/** Days of `year` covered by a pause, whether or not they fit in the allowance. */
export function pauseDaysUsed(pauses: readonly Pause[], year: number): number {
  return pausedDays(pauses).filter((day) => yearOf(day) === year).length;
}

export function pauseDaysLeft(pauses: readonly Pause[], year: number, allowance: number): number {
  return Math.max(0, allowance - pauseDaysUsed(pauses, year));
}

/** Days that really count as paused: the first `allowance` paused days of each year. */
export function effectivePauseDays(pauses: readonly Pause[], allowance: number): Set<LocalDate> {
  const result = new Set<LocalDate>();
  const usedByYear = new Map<number, number>();
  for (const day of pausedDays(pauses)) {
    const year = yearOf(day);
    const used = usedByYear.get(year) ?? 0;
    if (used >= allowance) continue;
    usedByYear.set(year, used + 1);
    result.add(day);
  }
  return result;
}

export type PauseError = 'invalidRange' | 'startInPast' | 'overlaps' | 'exceedsAllowance';

/**
 * Checks a new pause. It may start no earlier than the oldest day still editable
 * (yesterday before noon), so a pause cannot rescue a day already settled.
 */
export function validatePause(
  candidate: Pause,
  existing: readonly Pause[],
  allowance: number,
  now: Instant,
): PauseError | null {
  if (candidate.end < candidate.start) return 'invalidRange';
  const earliest = editableDays(now)[0];
  if (earliest !== undefined && candidate.start < earliest) return 'startInPast';
  if (existing.some((p) => p.start <= candidate.end && candidate.start <= p.end)) return 'overlaps';
  const all = [...existing, candidate];
  for (let year = yearOf(candidate.start); year <= yearOf(candidate.end); year++) {
    if (pauseDaysUsed(all, year) > allowance) return 'exceedsAllowance';
  }
  return null;
}
