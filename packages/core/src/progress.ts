/**
 * Progress of the current day (the ring on the Today screen) and of the current week.
 * These are live views: unlike streaks, they include days not settled yet.
 */
import { addDays, eachDay, isoWeekday, startOfWeek } from './dates';
import { createEvaluator } from './evaluate';
import { sugarJokersUsedInWeek } from './sugar';
import { thresholdsOn } from './thresholds';
import type { CoreInput, LocalDate } from './types';

export type RingItemId = 'vegLunch' | 'vegDinner' | 'noSnack' | 'noSugar' | 'core' | 'weighIn';

export interface DayProgress {
  date: LocalDate;
  items: { id: RingItemId; done: boolean }[];
  done: number;
  total: number;
}

/**
 * The four daily boxes, plus core and weigh-in only on the days they are planned
 * (x/4 to x/6). Volleyball never counts.
 */
export function dayProgress(input: CoreInput, date: LocalDate): DayProgress {
  const evaluator = createEvaluator(input);
  const { index } = evaluator;
  const weekday = isoWeekday(date);
  const items: DayProgress['items'] = [
    { id: 'vegLunch', done: index.isChecked(date, 'vegLunch') },
    { id: 'vegDinner', done: index.isChecked(date, 'vegDinner') },
    { id: 'noSnack', done: index.isChecked(date, 'noSnack') },
    { id: 'noSugar', done: evaluator.isDailyValidated('noSugar', date) },
  ];
  if (input.settings.coreDays.includes(weekday)) {
    items.push({ id: 'core', done: index.isChecked(date, 'core') });
  }
  if (input.settings.weighInDay === weekday) {
    items.push({ id: 'weighIn', done: evaluator.hasWeighInOn(date) });
  }
  return { date, items, done: items.filter((i) => i.done).length, total: items.length };
}

export interface WeekProgress {
  weekStart: LocalDate;
  /** `target` is null when the whole week is paused. */
  core: { done: number; target: number | null };
  weighIn: { done: boolean; due: boolean };
  vegChallenge: { done: boolean; due: boolean };
  sugarJokersLeft: number;
  volley: number;
}

export function weekProgress(input: CoreInput, date: LocalDate): WeekProgress {
  const evaluator = createEvaluator(input);
  const weekStart = startOfWeek(date);
  const core = evaluator.weeklyRequirement('core', weekStart);
  const days = eachDay(weekStart, addDays(weekStart, 6));
  return {
    weekStart,
    core: { done: evaluator.weeklyCount('core', weekStart), target: core.due ? core.target : null },
    weighIn: {
      done: evaluator.weeklyCount('weighIn', weekStart) > 0,
      due: evaluator.weeklyRequirement('weighIn', weekStart).due,
    },
    vegChallenge: {
      done: evaluator.weeklyCount('vegChallenge', weekStart) > 0,
      due: evaluator.weeklyRequirement('vegChallenge', weekStart).due,
    },
    sugarJokersLeft: Math.max(
      0,
      thresholdsOn(input.settings, weekStart).sugarJokersPerWeek -
        sugarJokersUsedInWeek(evaluator.index, weekStart),
    ),
    volley: days.filter((d) => evaluator.index.isChecked(d, 'volley')).length,
  };
}
