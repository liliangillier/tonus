/**
 * Runs a session plan hands-free. Pure state machine driven by timestamps (not by
 * counting timer ticks), so a throttled timer or a few seconds in the background never
 * make the session drift.
 *
 * Feedback: after the last side of an exercise, "Réussi" or "Trop dur" is due. It can be
 * given during the rest that follows; the next exercise waits for it. "Trop dur" can also
 * be pressed during the effort, which stops the exercise there.
 */
import {
  SESSIONS,
  getExercise,
  repDurationSec,
  type CompletedSession,
  type ExerciseResult,
  type PlanStep,
  type SessionType,
  type TrainingTiming,
} from '@tonus/core';

export interface RunnerState {
  plan: readonly PlanStep[];
  /** Index of the current step; equals plan.length once the last step is over. */
  stepIndex: number;
  stepStartedAt: number;
  pausedAt: number | null;
  /** Exercise (and round) whose feedback is due. */
  pending: { exerciseId: string; round: number } | null;
  /** Per exercise, one result per round (index = round - 1). */
  results: Record<string, ExerciseResult[]>;
  done: boolean;
}

export function startRunner(plan: readonly PlanStep[], now: number): RunnerState {
  return {
    plan,
    stepIndex: 0,
    stepStartedAt: now,
    pausedAt: null,
    pending: null,
    results: {},
    done: plan.length === 0,
  };
}

export const currentStep = (state: RunnerState): PlanStep | undefined =>
  state.plan[state.stepIndex];

export function elapsedMs(state: RunnerState, now: number): number {
  const step = currentStep(state);
  if (!step) return 0;
  const elapsed = (state.pausedAt ?? now) - state.stepStartedAt;
  return Math.min(Math.max(0, elapsed), step.durationSec * 1000);
}

export function remainingSec(state: RunnerState, now: number): number {
  const step = currentStep(state);
  if (!step) return 0;
  return Math.ceil((step.durationSec * 1000 - elapsedMs(state, now)) / 1000);
}

/** The step is over but the next exercise waits for "Réussi" or "Trop dur". */
export function isWaitingForFeedback(state: RunnerState, now: number): boolean {
  if (!state.pending || state.done) return false;
  const step = currentStep(state);
  if (!step) return true;
  return remainingSec(state, now) === 0 && state.plan[state.stepIndex + 1]?.kind === 'work';
}

export function tick(state: RunnerState, now: number): RunnerState {
  let s = state;
  while (!s.done && s.pausedAt === null) {
    const step = currentStep(s);
    if (!step) return s.pending ? s : { ...s, done: true };
    const end = s.stepStartedAt + step.durationSec * 1000;
    if (now < end) return s;

    const pending =
      step.kind === 'work' && step.lastOfExercise
        ? { exerciseId: step.exerciseId, round: step.round }
        : s.pending;
    const next = s.plan[s.stepIndex + 1];
    // The next exercise waits for the feedback on the previous one.
    if (next?.kind === 'work' && pending) return pending === s.pending ? s : { ...s, pending };
    s = { ...s, stepIndex: s.stepIndex + 1, stepStartedAt: end, pending };
    if (!next) return pending ? s : { ...s, done: true };
  }
  return s;
}

function record(
  results: RunnerState['results'],
  exerciseId: string,
  round: number,
  result: ExerciseResult,
): RunnerState['results'] {
  const list = [...(results[exerciseId] ?? [])];
  list[round - 1] = result;
  return { ...results, [exerciseId]: list };
}

export function giveFeedback(state: RunnerState, result: ExerciseResult, now: number): RunnerState {
  if (!state.pending || state.done) return state;
  const { exerciseId, round } = state.pending;
  const waiting = isWaitingForFeedback(state, now);
  let s: RunnerState = {
    ...state,
    pending: null,
    results: record(state.results, exerciseId, round, result),
  };
  if (!currentStep(s)) return { ...s, done: true };
  // Held at the end of a rest: the next exercise starts now.
  if (waiting) {
    s = { ...s, stepIndex: s.stepIndex + 1, stepStartedAt: now };
    if (s.pausedAt !== null) s = { ...s, pausedAt: now };
  }
  return s;
}

/** "Trop dur" during the effort: the exercise stops here, the rest starts now. */
export function stopTooHard(state: RunnerState, now: number): RunnerState {
  const step = currentStep(state);
  if (!step || step.kind !== 'work' || state.done) return state;
  const lastIndex = state.plan.findIndex(
    (s, i) =>
      i >= state.stepIndex &&
      s.kind === 'work' &&
      s.exerciseId === step.exerciseId &&
      s.round === step.round &&
      s.lastOfExercise,
  );
  const results = record(state.results, step.exerciseId, step.round, 'tooHard');
  const nextIndex = lastIndex + 1;
  return {
    ...state,
    results,
    pending: null,
    stepIndex: nextIndex,
    stepStartedAt: now,
    pausedAt: state.pausedAt === null ? null : now,
    done: nextIndex >= state.plan.length,
  };
}

export function pause(state: RunnerState, now: number): RunnerState {
  return state.pausedAt === null && !state.done ? { ...state, pausedAt: now } : state;
}

export function resume(state: RunnerState, now: number): RunnerState {
  if (state.pausedAt === null) return state;
  return { ...state, stepStartedAt: state.stepStartedAt + (now - state.pausedAt), pausedAt: null };
}

/** Repetitions completed in the current work step (reps exercises only). */
export function repsDone(state: RunnerState, now: number, timing: TrainingTiming): number {
  const step = currentStep(state);
  if (!step || step.kind !== 'work') return 0;
  return Math.min(step.target, Math.floor(elapsedMs(state, now) / (repDurationSec(timing) * 1000)));
}

/** What gets saved: every exercise of the session, with its target and per-round results. */
export function toCompletedSession(
  state: RunnerState,
  session: SessionType,
  targets: Readonly<Record<string, number>>,
  date: string,
  completedAt: string,
): CompletedSession {
  return {
    date,
    completedAt,
    session,
    exercises: SESSIONS[session].exercises.map((id) => {
      const exercise = getExercise(id);
      return {
        exerciseId: id,
        format: exercise.format,
        target: targets[id] ?? exercise.defaultTarget,
        results: (state.results[id] ?? []).filter((r): r is ExerciseResult => r !== undefined),
      };
    }),
  };
}
