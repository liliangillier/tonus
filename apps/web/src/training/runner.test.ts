import { DEFAULT_TIMING, buildSessionPlan, startTargetsFor, type PlanStep } from '@tonus/core';
import { describe, expect, it } from 'vitest';
import {
  currentStep,
  giveFeedback,
  isWaitingForFeedback,
  pause,
  remainingSec,
  repsDone,
  resume,
  startRunner,
  stopTooHard,
  tick,
  toCompletedSession,
  type RunnerState,
} from './runner';

const S = 1000;
const plan = buildSessionPlan('A', startTargetsFor('A'));

/** Advances to the end of the current step (ticking at that instant). */
function finishStep(state: RunnerState): { state: RunnerState; now: number } {
  const step = currentStep(state) as PlanStep;
  const now = state.stepStartedAt + step.durationSec * S;
  return { state: tick(state, now), now };
}

describe('déroulé d’une séance', () => {
  it('enchaîne préparation puis premier exercice sans toucher l’écran', () => {
    let state = startRunner(plan, 0);
    expect(currentStep(state)).toMatchObject({ kind: 'prepare' });
    state = tick(state, 9.9 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'prepare' });
    expect(remainingSec(state, 9.9 * S)).toBe(1);
    state = tick(state, 10 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'work', exerciseId: 'plank' });
  });

  it('après un exercice, le repos démarre et le retour est attendu', () => {
    let { state } = finishStep(startRunner(plan, 0)); // préparation
    ({ state } = finishStep(state)); // planche
    expect(currentStep(state)).toMatchObject({ kind: 'rest', exerciseId: 'deadBug' });
    expect(state.pending).toEqual({ exerciseId: 'plank', round: 1 });
  });

  it('l’exercice suivant attend « Réussi » ou « Trop dur », puis démarre aussitôt', () => {
    let { state } = finishStep(startRunner(plan, 0));
    ({ state } = finishStep(state)); // planche
    const restEnd = finishStep(state); // fin du repos sans retour
    const now = restEnd.now;
    state = tick(restEnd.state, now + 30 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'rest' });
    expect(isWaitingForFeedback(state, now + 30 * S)).toBe(true);

    state = giveFeedback(state, 'success', now + 31 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'work', exerciseId: 'deadBug', side: 'left' });
    expect(state.stepStartedAt).toBe(now + 31 * S);
    expect(state.results.plank).toEqual(['success']);
  });

  it('un retour donné pendant le repos n’écourte pas le repos', () => {
    const prepared = finishStep(startRunner(plan, 0));
    const plankDone = finishStep(prepared.state); // planche finie, repos commencé
    const now = plankDone.now;
    let state = giveFeedback(plankDone.state, 'success', now + 5 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'rest' });
    state = tick(state, now + 20 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'work', exerciseId: 'deadBug' });
  });

  it('exercice par côté : gauche, changement de côté, droite, puis le retour est attendu', () => {
    let { state } = finishStep(startRunner(plan, 0));
    ({ state } = finishStep(state));
    state = giveFeedback(state, 'success', state.stepStartedAt);
    ({ state } = finishStep(state)); // repos
    expect(currentStep(state)).toMatchObject({ kind: 'work', exerciseId: 'deadBug', side: 'left' });
    ({ state } = finishStep(state));
    expect(currentStep(state)).toMatchObject({ kind: 'switchSide', side: 'right' });
    expect(state.pending).toBeNull();
    ({ state } = finishStep(state));
    expect(currentStep(state)).toMatchObject({ kind: 'work', side: 'right' });
    ({ state } = finishStep(state));
    expect(state.pending).toEqual({ exerciseId: 'deadBug', round: 1 });
  });

  it('compte les répétitions au tempo (4 s par répétition)', () => {
    const steps: PlanStep[] = [
      {
        kind: 'work',
        exerciseId: 'deadBug',
        round: 1,
        side: 'left',
        lastOfExercise: true,
        target: 8,
        durationSec: 32,
      },
    ];
    const state = startRunner(steps, 0);
    expect(repsDone(state, 3.9 * S, DEFAULT_TIMING)).toBe(0);
    expect(repsDone(state, 4 * S, DEFAULT_TIMING)).toBe(1);
    expect(repsDone(state, 31 * S, DEFAULT_TIMING)).toBe(7);
    expect(repsDone(state, 40 * S, DEFAULT_TIMING)).toBe(8);
  });

  it('« Trop dur » pendant l’effort arrête l’exercice, côté restant compris', () => {
    let { state } = finishStep(startRunner(plan, 0));
    ({ state } = finishStep(state));
    state = giveFeedback(state, 'success', state.stepStartedAt);
    ({ state } = finishStep(state)); // dead bug gauche en cours
    const now = state.stepStartedAt + 10 * S;
    state = stopTooHard(state, now);
    expect(state.results.deadBug).toEqual(['tooHard']);
    expect(state.pending).toBeNull();
    expect(currentStep(state)).toMatchObject({ kind: 'rest', exerciseId: 'sidePlank' });
    expect(state.stepStartedAt).toBe(now);
  });

  it('la pause gèle le temps, la reprise repart où on en était', () => {
    let state = startRunner(plan, 0);
    state = pause(state, 4 * S);
    state = tick(state, 60 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'prepare' });
    expect(remainingSec(state, 60 * S)).toBe(6);
    state = resume(state, 60 * S);
    expect(remainingSec(state, 61 * S)).toBe(5);
    state = tick(state, 66 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'work', exerciseId: 'plank' });
  });

  it('plusieurs étapes passées en arrière-plan sont rattrapées, jusqu’au retour attendu', () => {
    let state = startRunner(plan, 0);
    state = tick(state, 10 * 60 * S);
    expect(currentStep(state)).toMatchObject({ kind: 'rest', exerciseId: 'deadBug' });
    expect(isWaitingForFeedback(state, 10 * 60 * S)).toBe(true);
  });

  it('une séance complète : 12 retours, puis terminée et prête à enregistrer', () => {
    let state = startRunner(plan, 0);
    let now = 0;
    let taps = 0;
    for (let guard = 0; guard < 500 && !state.done; guard++) {
      now += 5 * S;
      state = tick(state, now);
      if (state.pending) {
        state = giveFeedback(
          state,
          state.pending.exerciseId === 'plank' ? 'tooHard' : 'success',
          now,
        );
        taps++;
      }
    }
    expect(state.done).toBe(true);
    expect(taps).toBe(12);
    const saved = toCompletedSession(state, 'A', startTargetsFor('A'), '2027-01-04', 'x');
    expect(saved.exercises.find((e) => e.exerciseId === 'plank')).toMatchObject({
      format: 'hold',
      target: 30,
      results: ['tooHard', 'tooHard', 'tooHard'],
    });
    expect(saved.exercises.find((e) => e.exerciseId === 'deadBug')?.results).toEqual([
      'success',
      'success',
      'success',
    ]);
  });
});
