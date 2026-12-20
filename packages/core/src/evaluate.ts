/**
 * Whether each habit is validated on a day or in a week, from the resolved records.
 * Shared by the streak engine and the Today / week progress views.
 */
import { indexCheckIns, isRecordedInTime, type CheckInIndex } from './catchup';
import { addDays, eachDay, startOfWeek } from './dates';
import { effectivePauseDays } from './pause';
import { validSugarJokerDays } from './sugar';
import { thresholdsOn } from './thresholds';
import type { CoreInput, DailyHabitId, HabitId, LocalDate, WeeklyHabitId } from './types';

/** Minimum active days in a week for the weigh-in and the vegetable challenge to be due. */
export const MIN_ACTIVE_DAYS_FOR_WEEKLY_TASKS = 4;

/** What a week asks of a weekly habit: nothing (frozen) or a number of times. */
export type WeeklyRequirement = { due: false } | { due: true; target: number };

export interface Evaluator {
  readonly index: CheckInIndex;
  isHabitActive(habit: HabitId): boolean;
  isPaused(date: LocalDate): boolean;
  /** On or after the start date, and not paused. */
  isActiveDay(date: LocalDate): boolean;
  isDailyValidated(habit: DailyHabitId, date: LocalDate): boolean;
  /** True when the day's "no sugar" box is covered by a sugar joker within the allowance. */
  hasValidSugarJoker(date: LocalDate): boolean;
  hasWeighInOn(date: LocalDate): boolean;
  activeDaysInWeek(weekStart: LocalDate): number;
  weeklyRequirement(habit: WeeklyHabitId, weekStart: LocalDate): WeeklyRequirement;
  weeklyCount(habit: WeeklyHabitId, weekStart: LocalDate): number;
  isWeeklyValidated(habit: WeeklyHabitId, weekStart: LocalDate): boolean;
}

export function createEvaluator(input: CoreInput): Evaluator {
  const { settings } = input;
  const index = indexCheckIns(input.checkIns);
  const paused = effectivePauseDays(input.pauses, settings.pauseDaysPerYear);
  const sugarJokerDays = validSugarJokerDays(
    index,
    (weekStart) => thresholdsOn(settings, weekStart).sugarJokersPerWeek,
  );
  const inactive = new Set(settings.inactiveHabits ?? []);

  const weighings = input.weighings.filter((w) => isRecordedInTime(w.date, w.recordedAt));
  const weightDays = new Set(weighings.filter((w) => w.weightKg !== undefined).map((w) => w.date));
  const waistDays = new Set(weighings.filter((w) => w.waistCm !== undefined).map((w) => w.date));

  const weekDays = (weekStart: LocalDate) => eachDay(weekStart, addDays(weekStart, 6));
  const isActiveDay = (date: LocalDate) => date >= settings.startDate && !paused.has(date);
  const activeDaysInWeek = (weekStart: LocalDate) =>
    weekDays(startOfWeek(weekStart)).filter(isActiveDay).length;
  const hasValidSugarJoker = (date: LocalDate) => sugarJokerDays.has(date);

  const weeklyRequirement = (habit: WeeklyHabitId, weekStart: LocalDate): WeeklyRequirement => {
    const active = activeDaysInWeek(weekStart);
    if (habit === 'core') {
      if (active === 0) return { due: false };
      return {
        due: true,
        target: Math.ceil(
          (thresholdsOn(settings, startOfWeek(weekStart)).coreSessionsPerWeek * active) / 7,
        ),
      };
    }
    return active >= MIN_ACTIVE_DAYS_FOR_WEEKLY_TASKS ? { due: true, target: 1 } : { due: false };
  };

  const weeklyCount = (habit: WeeklyHabitId, weekStart: LocalDate): number => {
    const days = weekDays(startOfWeek(weekStart));
    switch (habit) {
      case 'core':
        return days.filter((d) => index.isChecked(d, 'core')).length;
      case 'vegChallenge':
        return days.some((d) => index.isChecked(d, 'vegChallenge')) ? 1 : 0;
      case 'weighIn':
        return days.some((d) => weightDays.has(d)) && days.some((d) => waistDays.has(d)) ? 1 : 0;
    }
  };

  return {
    index,
    isHabitActive: (habit) => !inactive.has(habit),
    isPaused: (date) => paused.has(date),
    isActiveDay,
    hasValidSugarJoker,
    isDailyValidated: (habit, date) => {
      switch (habit) {
        case 'veg': {
          const meals = [index.isChecked(date, 'vegLunch'), index.isChecked(date, 'vegDinner')];
          return meals.filter(Boolean).length >= thresholdsOn(settings, date).vegMealsPerDay;
        }
        case 'noSnack':
          return index.isChecked(date, 'noSnack');
        case 'noSugar':
          return index.isChecked(date, 'noSugar') || hasValidSugarJoker(date);
      }
    },
    hasWeighInOn: (date) => weightDays.has(date) && waistDays.has(date),
    activeDaysInWeek,
    weeklyRequirement,
    weeklyCount,
    isWeeklyValidated: (habit, weekStart) => {
      const requirement = weeklyRequirement(habit, weekStart);
      return requirement.due && weeklyCount(habit, weekStart) >= requirement.target;
    },
  };
}
