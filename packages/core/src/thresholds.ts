/**
 * Habit thresholds over time. Streaks are recomputed from the whole history, so a new
 * threshold must not rewrite weeks already lived: each change starts on a Monday, and a
 * change made once something is settled waits for the next Monday.
 */
import { lastSettledDay } from './catchup';
import { addDays, startOfWeek, todayInParis } from './dates';
import type { Instant, LocalDate, Settings, ThresholdChange, Thresholds } from './types';

export const THRESHOLD_LIMITS = {
  coreSessionsPerWeek: { min: 1, max: 7 },
  sugarJokersPerWeek: { min: 0, max: 7 },
} as const;

const pick = (t: Thresholds): Thresholds => ({
  vegMealsPerDay: t.vegMealsPerDay,
  coreSessionsPerWeek: t.coreSessionsPerWeek,
  sugarJokersPerWeek: t.sugarJokersPerWeek,
});

const sameThresholds = (a: Thresholds, b: Thresholds) =>
  a.vegMealsPerDay === b.vegMealsPerDay &&
  a.coreSessionsPerWeek === b.coreSessionsPerWeek &&
  a.sugarJokersPerWeek === b.sugarJokersPerWeek;

const sortedChanges = (settings: Settings): ThresholdChange[] =>
  [...(settings.thresholdChanges ?? [])].sort((a, b) => a.from.localeCompare(b.from));

/** The thresholds in force on `date`. */
export function thresholdsOn(settings: Settings, date: LocalDate): Thresholds {
  let current = pick(settings);
  for (const change of sortedChanges(settings)) {
    if (change.from <= date) current = pick(change);
  }
  return current;
}

/** The thresholds that will apply once every planned change has started: what the settings show. */
export function upcomingThresholds(settings: Settings): Thresholds {
  const last = sortedChanges(settings).at(-1);
  return last ? pick(last) : pick(settings);
}

/** The Monday a change made at `now` would start on, or null if it applies right away. */
export function thresholdChangeStart(settings: Settings, now: Instant): LocalDate | null {
  if (lastSettledDay(now) < settings.startDate) return null;
  return addDays(startOfWeek(todayInParis(now)), 7);
}

/**
 * Sets new thresholds. Before the first settlement they simply replace the starting values;
 * afterwards they start next Monday, replacing any change not started yet.
 */
export function updateThresholds(settings: Settings, next: Thresholds, now: Instant): Settings {
  const from = thresholdChangeStart(settings, now);
  if (from === null) return { ...settings, ...pick(next), thresholdChanges: [] };
  const started = sortedChanges(settings).filter((change) => change.from < from);
  const before = thresholdsOn({ ...settings, thresholdChanges: started }, addDays(from, -1));
  return {
    ...settings,
    thresholdChanges: sameThresholds(before, next)
      ? started
      : [...started, { from, ...pick(next) }],
  };
}
