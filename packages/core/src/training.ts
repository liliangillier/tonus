/**
 * Guided core sessions: progressive overload and which session to suggest.
 */
import { startOfWeek, toEpochMs } from './dates';
import type { CompletedSession, ExerciseFormat, LocalDate, SessionType } from './types';

/** Added to an exercise's target when every round of it succeeded. */
export const PROGRESSION_STEP: Record<ExerciseFormat, number> = { hold: 5, reps: 1 };

export const SESSION_ROTATION: readonly SessionType[] = ['A', 'B', 'C'];

const byCompletion = (a: CompletedSession, b: CompletedSession) =>
  toEpochMs(a.completedAt) - toEpochMs(b.completedAt);

/**
 * Targets for the next session of type `session`. For each exercise, starts from the last
 * session of the same type that included it: all rounds "success" adds one step, any
 * "too hard" keeps the value. Exercises never done in that session use `startTargets`.
 */
export function nextTargets(
  history: readonly CompletedSession[],
  session: SessionType,
  startTargets: Readonly<Record<string, number>>,
): Record<string, number> {
  const sameType = history
    .filter((s) => s.session === session)
    .sort(byCompletion)
    .reverse();
  const targets: Record<string, number> = {};
  for (const [exerciseId, startValue] of Object.entries(startTargets)) {
    let target = startValue;
    for (const done of sameType) {
      const exercise = done.exercises.find((e) => e.exerciseId === exerciseId);
      if (!exercise) continue;
      const allSucceeded =
        exercise.results.length > 0 && exercise.results.every((r) => r === 'success');
      target = exercise.target + (allSucceeded ? PROGRESSION_STEP[exercise.format] : 0);
      break;
    }
    targets[exerciseId] = target;
  }
  return targets;
}

export interface ExerciseProgress {
  /** Target of the first session that included the exercise. */
  first: number;
  /** Target of the most recent one. */
  latest: number;
  /** Sessions that included the exercise. */
  sessions: number;
}

/** How an exercise has progressed across all sessions (any type). Null if never done. */
export function exerciseProgress(
  history: readonly CompletedSession[],
  exerciseId: string,
): ExerciseProgress | null {
  const done = [...history]
    .sort(byCompletion)
    .flatMap((s) => s.exercises.filter((e) => e.exerciseId === exerciseId));
  const first = done[0];
  const latest = done[done.length - 1];
  if (!first || !latest) return null;
  return { first: first.target, latest: latest.target, sessions: done.length };
}

/** A, B then C within a week; starts again at A after three sessions or on Monday. */
export function suggestNextSession(
  history: readonly CompletedSession[],
  today: LocalDate,
): SessionType {
  const week = startOfWeek(today);
  const doneThisWeek = history.filter((s) => startOfWeek(s.date) === week).length;
  return SESSION_ROTATION[doneThisWeek % SESSION_ROTATION.length] ?? 'A';
}
