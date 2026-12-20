import { DEFAULT_TIMING, getExercise, type ExerciseResult, type PlanStep } from '@tonus/core';
import { useEffect, useRef, useState } from 'react';
import { cues } from './cues';
import {
  currentStep,
  elapsedMs,
  giveFeedback,
  isWaitingForFeedback,
  pause,
  remainingSec,
  repsDone,
  resume,
  startRunner,
  stopTooHard,
  tick,
  type RunnerState,
} from './runner';

const TICK_MS = 200;
const timing = DEFAULT_TIMING;

/** Drives a plan in real time and plays the cues (beeps, vibration) at each transition. */
export function useSessionRunner(plan: readonly PlanStep[]) {
  const [state, setState] = useState<RunnerState>(() => startRunner(plan, Date.now()));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setState((s) => tick(s, t));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const step = currentStep(state);
  const remaining = remainingSec(state, now);
  const waiting = isWaitingForFeedback(state, now);
  const isRepsWork = step?.kind === 'work' && getExercise(step.exerciseId).format === 'reps';
  const repPhase = isRepsWork ? Math.floor(elapsedMs(state, now) / (timing.repOutSec * 1000)) : -1;
  const paused = state.pausedAt !== null;

  // Sound and vibration, on changes only.
  const previous = useRef({
    stepIndex: state.stepIndex,
    remaining,
    waiting,
    repPhase,
    done: state.done,
  });
  useEffect(() => {
    const before = previous.current;
    previous.current = {
      stepIndex: state.stepIndex,
      remaining,
      waiting,
      repPhase,
      done: state.done,
    };
    if (paused) return;
    if (state.done && !before.done) return cues.finished();
    if (state.stepIndex !== before.stepIndex && step) {
      return step.kind === 'work' ? cues.workStart() : cues.rest();
    }
    if (waiting && !before.waiting) return cues.feedbackDue();
    if (isRepsWork && repPhase > 0 && repPhase !== before.repPhase) {
      return repPhase % 2 === 0 ? cues.repOut() : cues.repBack();
    }
    if (!isRepsWork && remaining !== before.remaining && remaining >= 1 && remaining <= 3) {
      cues.countdown();
    }
  }, [state.stepIndex, state.done, remaining, waiting, repPhase, isRepsWork, paused, step]);

  return {
    state,
    step,
    now,
    remaining,
    waiting,
    paused,
    reps: repsDone(state, now, timing),
    feedback: (result: ExerciseResult) =>
      setState((s) => {
        const t = Date.now();
        if (s.pending) return giveFeedback(s, result, t);
        return result === 'tooHard' ? stopTooHard(s, t) : s;
      }),
    togglePause: () =>
      setState((s) => (s.pausedAt === null ? pause(s, Date.now()) : resume(s, Date.now()))),
  };
}
