/** A calendar day in Paris, formatted `YYYY-MM-DD`. */
export type LocalDate = string;

/** A point in time: a Date, an ISO 8601 string with offset, or epoch milliseconds. */
export type Instant = Date | string | number;

/** 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const DAILY_HABITS = ['veg', 'noSnack', 'noSugar'] as const;
export const WEEKLY_HABITS = ['core', 'weighIn', 'vegChallenge'] as const;
/** All habits, in display order. Also the tie-break order when jokers run short. */
export const HABITS = [...DAILY_HABITS, ...WEEKLY_HABITS] as const;

export type DailyHabitId = (typeof DAILY_HABITS)[number];
export type WeeklyHabitId = (typeof WEEKLY_HABITS)[number];
export type HabitId = DailyHabitId | WeeklyHabitId;

/** A box the user can tick for a given day. */
export type CheckItem =
  | 'vegLunch'
  | 'vegDinner'
  | 'noSnack'
  | 'noSugar'
  /** A sugar joker declared for the day: validates "no sugar" (2 per week). */
  | 'sugarJoker'
  /** A core session done that day (ticked automatically at the end of a guided session). */
  | 'core'
  /** Volleyball practice or match: tracked, never counted as core. */
  | 'volley'
  | 'vegChallenge';

/**
 * One tick or untick. Several records may exist for the same day and item: the latest one
 * recorded before the catch-up deadline wins.
 */
export interface CheckIn {
  date: LocalDate;
  item: CheckItem;
  value: boolean;
  recordedAt: Instant;
}

export interface Weighing {
  date: LocalDate;
  weightKg?: number;
  waistCm?: number;
  fatPct?: number;
  source: 'manual' | 'healthConnect';
  recordedAt: Instant;
}

/** A pause, both bounds included. */
export interface Pause {
  start: LocalDate;
  end: LocalDate;
}

export interface Settings {
  /** First day tracked. Nothing before it is settled; its week is prorated. */
  startDate: LocalDate;
  pauseDaysPerYear: number;
  coreSessionsPerWeek: number;
  sugarJokersPerWeek: number;
  /** Days on which a core session is planned (shown in the Today ring). */
  coreDays: readonly IsoWeekday[];
  /** Day of the weekly weigh-in (shown in the Today ring, morning reminder). */
  weighInDay: IsoWeekday;
  inactiveHabits?: readonly HabitId[];
}

export const DEFAULT_SETTINGS: Omit<Settings, 'startDate'> = {
  pauseDaysPerYear: 14,
  coreSessionsPerWeek: 3,
  sugarJokersPerWeek: 2,
  coreDays: [1, 3, 5],
  weighInDay: 1,
};

/** Everything the rules need. Streaks are always recomputed from this, never stored. */
export interface CoreInput {
  settings: Settings;
  checkIns: readonly CheckIn[];
  weighings: readonly Weighing[];
  pauses: readonly Pause[];
}

export type SessionType = 'A' | 'B' | 'C';
export type ExerciseFormat = 'hold' | 'reps';
export type ExerciseResult = 'success' | 'tooHard';

export interface CompletedSession {
  date: LocalDate;
  completedAt: Instant;
  session: SessionType;
  exercises: readonly {
    exerciseId: string;
    format: ExerciseFormat;
    /** Seconds of hold, or repetitions (per side when the exercise is one-sided). */
    target: number;
    /** One result per round. */
    results: readonly ExerciseResult[];
  }[];
}
