/**
 * Streak engine. Replays every settled day in order, from the start date to the last
 * settled day, and derives streaks, records and the shared joker reserve.
 *
 * Rules (see docs/cahier-des-charges.md, « Décisions prises »):
 * - A validated day (or week) adds 1 to the habit's streak.
 * - 7 real validated days in a row (4 weeks for a weekly habit) earn one streak joker.
 *   A day saved by a joker resets that counter without breaking the streak.
 * - A missed day spends a joker if one is left: the streak is kept without +1.
 *   Without a joker the streak drops to 0; the record stays.
 * - The reserve is shared and capped at 3; a joker earned beyond that is lost.
 * - Paused days, and weeks with nothing due, are frozen: nothing changes.
 * - A week is settled together with its Sunday (Monday at noon).
 *
 * Choices made here where the specification is silent:
 * - A joker is never spent on a streak that is already 0.
 * - Within one day, jokers earned and spent are netted before the cap applies: earning
 *   a joker on the day another is spent never loses it, even with a full reserve.
 * - When jokers run short, the longest current streaks are protected first
 *   (ties: habit display order).
 */
import { lastSettledDay } from './catchup';
import { addDays, isoWeekday, startOfWeek } from './dates';
import { createEvaluator, type Evaluator } from './evaluate';
import {
  DAILY_HABITS,
  HABITS,
  WEEKLY_HABITS,
  type CoreInput,
  type DailyHabitId,
  type HabitId,
  type Instant,
  type LocalDate,
} from './types';

/** Maximum number of streak jokers held in the shared reserve. */
export const MAX_STREAK_JOKERS = 3;
/** Real validated days in a row that earn a joker on a daily habit. */
export const DAILY_RUN_FOR_JOKER = 7;
/** Real successful weeks in a row that earn a joker on a weekly habit. */
export const WEEKLY_RUN_FOR_JOKER = 4;

export interface HabitStreak {
  current: number;
  record: number;
  /** Real successes in a row counted towards the next joker. */
  cleanRun: number;
}

export type SettlementOutcome = 'success' | 'saved' | 'missed' | 'frozen';

export interface Settlement {
  habit: HabitId;
  /** The day, or the Monday of the week. */
  period: LocalDate;
  /** Day the outcome belongs to (the Sunday for a week); final at noon the next day. */
  settledOn: LocalDate;
  outcome: SettlementOutcome;
  /** Streak after this settlement. */
  streak: number;
}

export interface JokerEvent {
  date: LocalDate;
  habit: HabitId;
  kind: 'earned' | 'used' | 'lost';
}

export interface StreakState {
  habits: Record<HabitId, HabitStreak>;
  jokers: number;
  /** Last day included in the computation, or null if nothing is settled yet. */
  settledThrough: LocalDate | null;
  settlements: Settlement[];
  jokerEvents: JokerEvent[];
}

interface PendingResult {
  habit: HabitId;
  period: LocalDate;
  validated: boolean;
}

export function computeStreaks(input: CoreInput, now: Instant): StreakState {
  const evaluator = createEvaluator(input);
  const habits = Object.fromEntries(
    HABITS.map((h) => [h, { current: 0, record: 0, cleanRun: 0 }]),
  ) as Record<HabitId, HabitStreak>;
  const settlements: Settlement[] = [];
  const jokerEvents: JokerEvent[] = [];
  let jokers = 0;

  const start = input.settings.startDate;
  const end = lastSettledDay(now);

  for (let day = start; day <= end; day = addDays(day, 1)) {
    const results: PendingResult[] = [];
    const record = (habit: HabitId, period: LocalDate, outcome: SettlementOutcome) =>
      settlements.push({ habit, period, settledOn: day, outcome, streak: habits[habit].current });

    for (const habit of DAILY_HABITS) {
      if (!evaluator.isHabitActive(habit)) continue;
      if (evaluator.isPaused(day)) record(habit, day, 'frozen');
      else results.push({ habit, period: day, validated: evaluator.isDailyValidated(habit, day) });
    }

    if (isoWeekday(day) === 7) {
      const week = startOfWeek(day);
      for (const habit of WEEKLY_HABITS) {
        if (!evaluator.isHabitActive(habit)) continue;
        if (!evaluator.weeklyRequirement(habit, week).due) record(habit, week, 'frozen');
        else
          results.push({
            habit,
            period: week,
            validated: evaluator.isWeeklyValidated(habit, week),
          });
      }
    }

    // Successes first: they may earn jokers usable for today's misses.
    let available = jokers;
    const earners: HabitId[] = [];
    for (const { habit, period, validated } of results) {
      if (!validated) continue;
      const streak = habits[habit];
      streak.current += 1;
      streak.record = Math.max(streak.record, streak.current);
      streak.cleanRun += 1;
      const runForJoker = (WEEKLY_HABITS as readonly HabitId[]).includes(habit)
        ? WEEKLY_RUN_FOR_JOKER
        : DAILY_RUN_FOR_JOKER;
      if (streak.cleanRun >= runForJoker) {
        streak.cleanRun = 0;
        available += 1;
        earners.push(habit);
        jokerEvents.push({ date: day, habit, kind: 'earned' });
      }
      record(habit, period, 'success');
    }

    const misses = results
      .filter((r) => !r.validated)
      .sort(
        (a, b) =>
          habits[b.habit].current - habits[a.habit].current ||
          HABITS.indexOf(a.habit) - HABITS.indexOf(b.habit),
      );
    for (const { habit, period } of misses) {
      const streak = habits[habit];
      if (streak.current > 0 && available > 0) {
        available -= 1;
        streak.cleanRun = 0;
        jokerEvents.push({ date: day, habit, kind: 'used' });
        record(habit, period, 'saved');
      } else {
        streak.current = 0;
        streak.cleanRun = 0;
        record(habit, period, 'missed');
      }
    }

    // The reserve held at most 3 before today, so any overflow comes from today's earnings.
    const overflow = Math.max(0, available - MAX_STREAK_JOKERS);
    if (overflow > 0) {
      for (const habit of earners.slice(-overflow))
        jokerEvents.push({ date: day, habit, kind: 'lost' });
    }
    jokers = available - overflow;
  }

  return {
    habits,
    jokers,
    settledThrough: end >= start ? end : null,
    settlements,
    jokerEvents,
  };
}

/**
 * The streak shown live while ticking: the settled streak plus the days after the last
 * settled day, up to `date`, that are already validated. Misses are left to the next
 * settlement, which decides whether a joker saves them.
 */
export function liveStreak(
  evaluator: Evaluator,
  state: StreakState,
  habit: DailyHabitId,
  date: LocalDate,
): number {
  let streak = state.habits[habit].current;
  if (!evaluator.isHabitActive(habit)) return streak;
  // Nothing settled yet: at most yesterday is pending (isActiveDay skips days before start).
  const from = state.settledThrough ? addDays(state.settledThrough, 1) : addDays(date, -1);
  for (let day = from; day <= date; day = addDays(day, 1)) {
    if (evaluator.isActiveDay(day) && evaluator.isDailyValidated(habit, day)) streak += 1;
  }
  return streak;
}
