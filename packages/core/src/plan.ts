/**
 * A guided session as a list of timed steps, so the screen can run it hands-free:
 * prepare, then for each round and exercise the work (per side when needed), a short
 * side switch, and a rest that shows the next exercise.
 */
import { SESSIONS, getExercise } from './catalog';
import type { SessionType } from './types';

export interface TrainingTiming {
  rounds: number;
  /** Before the first exercise: time to lie down. */
  prepareSec: number;
  restSec: number;
  /** Between two rounds. */
  roundRestSec: number;
  switchSideSec: number;
  /** One repetition: going out, then coming back. */
  repOutSec: number;
  repBackSec: number;
}

export const DEFAULT_TIMING: TrainingTiming = {
  rounds: 3,
  prepareSec: 10,
  restSec: 20,
  roundRestSec: 60,
  switchSideSec: 5,
  repOutSec: 2,
  repBackSec: 2,
};

export type Side = 'left' | 'right';

export type PlanStep =
  | { kind: 'prepare'; exerciseId: string; round: number; durationSec: number }
  | {
      kind: 'work';
      exerciseId: string;
      round: number;
      side: Side | null;
      /** Last work step of this exercise in this round: feedback is due after it. */
      lastOfExercise: boolean;
      target: number;
      durationSec: number;
    }
  | { kind: 'switchSide'; exerciseId: string; round: number; side: Side; durationSec: number }
  /** `exerciseId` is the exercise coming next. */
  | { kind: 'rest' | 'roundRest'; exerciseId: string; round: number; durationSec: number };

export const repDurationSec = (timing: TrainingTiming) => timing.repOutSec + timing.repBackSec;

export function buildSessionPlan(
  session: SessionType,
  targets: Readonly<Record<string, number>>,
  timing: TrainingTiming = DEFAULT_TIMING,
): PlanStep[] {
  const definition = SESSIONS[session];
  const exercises = definition.exercises.map(getExercise);
  const restSec = definition.restSec ?? timing.restSec;
  const first = exercises[0];
  if (!first) return [];
  const steps: PlanStep[] = [
    { kind: 'prepare', exerciseId: first.id, round: 1, durationSec: timing.prepareSec },
  ];

  for (let round = 1; round <= timing.rounds; round++) {
    exercises.forEach((exercise, index) => {
      const target = targets[exercise.id] ?? exercise.defaultTarget;
      const durationSec = exercise.format === 'hold' ? target : target * repDurationSec(timing);
      const sides: (Side | null)[] = exercise.perSide ? ['left', 'right'] : [null];
      sides.forEach((side, sideIndex) => {
        if (sideIndex > 0 && side) {
          steps.push({
            kind: 'switchSide',
            exerciseId: exercise.id,
            round,
            side,
            durationSec: timing.switchSideSec,
          });
        }
        steps.push({
          kind: 'work',
          exerciseId: exercise.id,
          round,
          side,
          lastOfExercise: sideIndex === sides.length - 1,
          target,
          durationSec,
        });
      });

      const next = exercises[index + 1];
      if (next) {
        steps.push({ kind: 'rest', exerciseId: next.id, round, durationSec: restSec });
      } else if (round < timing.rounds) {
        steps.push({
          kind: 'roundRest',
          exerciseId: first.id,
          round: round + 1,
          durationSec: timing.roundRestSec,
        });
      }
    });
  }
  return steps;
}

export const planDurationSec = (plan: readonly PlanStep[]) =>
  plan.reduce((total, step) => total + step.durationSec, 0);
