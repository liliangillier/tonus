import { describe, expect, it } from 'vitest';
import { EXERCISES, SESSIONS, startTargetsFor } from './catalog';
import { DEFAULT_TIMING, buildSessionPlan, planDurationSec } from './plan';
import type { SessionType } from './types';

describe('catalogue', () => {
  it('8 exercices, chacun avec des points clés et une valeur de départ', () => {
    const all = Object.values(EXERCISES);
    expect(all).toHaveLength(8);
    for (const exercise of all) {
      expect(exercise.cues.length).toBeGreaterThanOrEqual(2);
      expect(exercise.defaultTarget).toBeGreaterThan(0);
    }
  });

  it('séances A, B et C du cahier des charges', () => {
    expect(SESSIONS.A.exercises).toEqual(['plank', 'deadBug', 'sidePlank', 'bulgarianSplitSquat']);
    expect(SESSIONS.B.exercises).toEqual([
      'hollowHold',
      'pallofPress',
      'copenhagenPlank',
      'lateralLunge',
    ]);
    expect(SESSIONS.C.exercises).toEqual([
      'plank',
      'pallofPress',
      'lateralLunge',
      'sidePlank',
      'deadBug',
    ]);
  });

  it('valeurs de départ : celles réglées, sinon celles du catalogue', () => {
    expect(startTargetsFor('A', { plank: 45 })).toEqual({
      plank: 45,
      deadBug: 8,
      sidePlank: 25,
      bulgarianSplitSquat: 8,
    });
  });
});

describe('plan de séance', () => {
  const planA = buildSessionPlan('A', startTargetsFor('A'));

  it('commence par une préparation sur le premier exercice', () => {
    expect(planA[0]).toMatchObject({ kind: 'prepare', exerciseId: 'plank' });
  });

  it('3 tours de chaque exercice, côté gauche puis droit pour les exercices par côté', () => {
    const work = planA.filter((s) => s.kind === 'work');
    // Planche (1) + dead bug (2) + planche latérale (2) + squat bulgare (2) = 7 par tour.
    expect(work).toHaveLength(21);
    const deadBug = work.filter((s) => s.exerciseId === 'deadBug' && s.round === 1);
    expect(deadBug.map((s) => s.side)).toEqual(['left', 'right']);
    expect(deadBug.map((s) => s.lastOfExercise)).toEqual([false, true]);
  });

  it('un changement de côté entre les deux côtés', () => {
    const i = planA.findIndex((s) => s.kind === 'work' && s.exerciseId === 'deadBug');
    expect(planA[i + 1]).toMatchObject({ kind: 'switchSide', side: 'right', durationSec: 5 });
  });

  it('maintien : la durée est la cible ; répétitions : 4 s par répétition', () => {
    const plank = planA.find((s) => s.kind === 'work' && s.exerciseId === 'plank');
    const deadBug = planA.find((s) => s.kind === 'work' && s.exerciseId === 'deadBug');
    expect(plank?.durationSec).toBe(30);
    expect(deadBug?.durationSec).toBe(8 * 4);
  });

  it('repos qui annonce l’exercice suivant, repos long entre les tours, rien après la fin', () => {
    const i = planA.findIndex((s) => s.kind === 'work' && s.exerciseId === 'plank');
    expect(planA[i + 1]).toMatchObject({ kind: 'rest', exerciseId: 'deadBug', durationSec: 20 });
    const roundRests = planA.filter((s) => s.kind === 'roundRest');
    expect(roundRests.map((s) => s.round)).toEqual([2, 3]);
    expect(planA.at(-1)).toMatchObject({ kind: 'work', round: 3, lastOfExercise: true });
  });

  it('utilise les cibles données (progression)', () => {
    const plan = buildSessionPlan('A', { ...startTargetsFor('A'), plank: 45 });
    expect(plan.find((s) => s.kind === 'work' && s.exerciseId === 'plank')?.durationSec).toBe(45);
  });

  it.each<SessionType>(['A', 'B', 'C'])(
    'la séance %s dure entre 15 et 20 minutes avec les valeurs de départ',
    (session) => {
      const minutes = planDurationSec(buildSessionPlan(session, startTargetsFor(session))) / 60;
      expect(minutes).toBeGreaterThanOrEqual(15);
      expect(minutes).toBeLessThanOrEqual(20);
    },
  );

  it('le circuit C a des repos plus courts', () => {
    const plan = buildSessionPlan('C', startTargetsFor('C'));
    expect(plan.find((s) => s.kind === 'rest')?.durationSec).toBe(10);
  });

  it('le nombre de tours est réglable', () => {
    const plan = buildSessionPlan('B', startTargetsFor('B'), { ...DEFAULT_TIMING, rounds: 2 });
    expect(Math.max(...plan.map((s) => s.round))).toBe(2);
  });
});
