import { describe, expect, it } from 'vitest';
import { exerciseProgress, nextTargets, suggestNextSession } from './training';
import type { CompletedSession } from './types';

const session = (
  completedAt: string,
  type: CompletedSession['session'],
  exercises: CompletedSession['exercises'],
): CompletedSession => ({ date: completedAt.slice(0, 10), completedAt, session: type, exercises });

describe('progression des séances', () => {
  const start = { plank: 30, deadBug: 8 };

  it('sans historique, on part des valeurs de départ', () => {
    expect(nextTargets([], 'A', start)).toEqual(start);
  });

  it('tout réussi : +5 s de maintien, +1 répétition', () => {
    const history = [
      session('2027-01-04T18:00:00Z', 'A', [
        {
          exerciseId: 'plank',
          format: 'hold',
          target: 30,
          results: ['success', 'success', 'success'],
        },
        {
          exerciseId: 'deadBug',
          format: 'reps',
          target: 8,
          results: ['success', 'success', 'success'],
        },
      ]),
    ];
    expect(nextTargets(history, 'A', start)).toEqual({ plank: 35, deadBug: 9 });
  });

  it('un seul « trop dur » : la valeur de cet exercice ne bouge pas, les autres progressent', () => {
    const history = [
      session('2027-01-04T18:00:00Z', 'A', [
        {
          exerciseId: 'plank',
          format: 'hold',
          target: 30,
          results: ['success', 'tooHard', 'success'],
        },
        {
          exerciseId: 'deadBug',
          format: 'reps',
          target: 8,
          results: ['success', 'success', 'success'],
        },
      ]),
    ];
    expect(nextTargets(history, 'A', start)).toEqual({ plank: 30, deadBug: 9 });
  });

  it('se base sur la dernière séance du même type, pas sur les autres types', () => {
    const history = [
      session('2027-01-04T18:00:00Z', 'A', [
        { exerciseId: 'plank', format: 'hold', target: 30, results: ['success'] },
      ]),
      session('2027-01-08T18:00:00Z', 'C', [
        { exerciseId: 'plank', format: 'hold', target: 50, results: ['success'] },
      ]),
      session('2027-01-11T18:00:00Z', 'A', [
        { exerciseId: 'plank', format: 'hold', target: 35, results: ['tooHard'] },
      ]),
    ];
    expect(nextTargets(history, 'A', start)).toEqual({ plank: 35, deadBug: 8 });
    expect(nextTargets(history, 'C', { plank: 30 })).toEqual({ plank: 55 });
  });

  it('un exercice sans résultat ne progresse pas', () => {
    const history = [
      session('2027-01-04T18:00:00Z', 'A', [
        { exerciseId: 'plank', format: 'hold', target: 30, results: [] },
      ]),
    ];
    expect(nextTargets(history, 'A', start).plank).toBe(30);
  });
});

describe('progression d’un exercice', () => {
  it('première et dernière valeur, toutes séances confondues, dans l’ordre chronologique', () => {
    const history = [
      session('2027-01-11T18:00:00Z', 'C', [
        { exerciseId: 'plank', format: 'hold', target: 40, results: ['success'] },
      ]),
      session('2027-01-04T18:00:00Z', 'A', [
        { exerciseId: 'plank', format: 'hold', target: 30, results: ['success'] },
      ]),
      session('2027-01-06T18:00:00Z', 'B', [
        { exerciseId: 'hollowHold', format: 'hold', target: 25, results: ['success'] },
      ]),
    ];
    expect(exerciseProgress(history, 'plank')).toEqual({ first: 30, latest: 40, sessions: 2 });
  });

  it('jamais fait : rien', () => {
    expect(exerciseProgress([], 'plank')).toBeNull();
  });
});

describe('séance proposée : A, B puis C dans la semaine', () => {
  it('A en début de semaine, puis B, puis C, puis on recommence', () => {
    const a = session('2027-01-04T18:00:00Z', 'A', []);
    const b = session('2027-01-06T18:00:00Z', 'B', []);
    const c = session('2027-01-08T18:00:00Z', 'C', []);
    expect(suggestNextSession([], '2027-01-04')).toBe('A');
    expect(suggestNextSession([a], '2027-01-05')).toBe('B');
    expect(suggestNextSession([a, b], '2027-01-07')).toBe('C');
    expect(suggestNextSession([a, b, c], '2027-01-09')).toBe('A');
  });

  it('les séances de la semaine précédente ne comptent pas', () => {
    const a = session('2027-01-04T18:00:00Z', 'A', []);
    expect(suggestNextSession([a], '2027-01-11')).toBe('A');
  });
});
