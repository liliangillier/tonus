import { describe, expect, it } from 'vitest';
import { createEvaluator } from './evaluate';
import { weekProgress } from './progress';
import { computeStreaks } from './streaks';
import { sugarJokersLeft } from './sugar';
import { check, checkDays, makeInput, settledAfter } from './test-helpers';
import { thresholdsOn, updateThresholds, upcomingThresholds } from './thresholds';
import type { Settings, Thresholds } from './types';

const base = makeInput().settings;
const withChange = (change: Partial<Thresholds>) =>
  makeInput({
    settings: {
      thresholdChanges: [
        {
          from: '2027-01-18',
          vegMealsPerDay: 2,
          coreSessionsPerWeek: 3,
          sugarJokersPerWeek: 2,
          ...change,
        },
      ],
    },
  });

describe('seuils en vigueur', () => {
  it('sans changement : les valeurs de départ', () => {
    expect(thresholdsOn(base, '2027-06-01')).toEqual({
      vegMealsPerDay: 2,
      coreSessionsPerWeek: 3,
      sugarJokersPerWeek: 2,
    });
  });

  it('un changement vaut à partir de son lundi, pas avant', () => {
    const { settings } = withChange({ coreSessionsPerWeek: 4 });
    expect(thresholdsOn(settings, '2027-01-17').coreSessionsPerWeek).toBe(3);
    expect(thresholdsOn(settings, '2027-01-18').coreSessionsPerWeek).toBe(4);
    expect(thresholdsOn(settings, '2027-03-01').coreSessionsPerWeek).toBe(4);
  });

  it('plusieurs changements : le plus récent déjà commencé', () => {
    const settings: Settings = {
      ...base,
      thresholdChanges: [
        { from: '2027-02-01', vegMealsPerDay: 2, coreSessionsPerWeek: 5, sugarJokersPerWeek: 2 },
        { from: '2027-01-18', vegMealsPerDay: 2, coreSessionsPerWeek: 4, sugarJokersPerWeek: 2 },
      ],
    };
    expect(thresholdsOn(settings, '2027-01-25').coreSessionsPerWeek).toBe(4);
    expect(thresholdsOn(settings, '2027-02-03').coreSessionsPerWeek).toBe(5);
    expect(upcomingThresholds(settings).coreSessionsPerWeek).toBe(5);
  });
});

describe('les règles lisent le seuil de leur jour ou de leur semaine', () => {
  it('légumes à 1 repas : le déjeuner ou le dîner suffit', () => {
    const input = withChange({ vegMealsPerDay: 1 });
    const evaluator = createEvaluator({
      ...input,
      checkIns: [...check('2027-01-11', 'vegLunch'), ...check('2027-01-18', 'vegDinner')],
    });
    expect(evaluator.isDailyValidated('veg', '2027-01-11')).toBe(false);
    expect(evaluator.isDailyValidated('veg', '2027-01-18')).toBe(true);
  });

  it('gainage : la cible de chaque semaine suit son propre seuil', () => {
    const input = withChange({ coreSessionsPerWeek: 2 });
    const evaluator = createEvaluator(input);
    expect(evaluator.weeklyRequirement('core', '2027-01-11')).toEqual({ due: true, target: 3 });
    expect(evaluator.weeklyRequirement('core', '2027-01-18')).toEqual({ due: true, target: 2 });
  });

  it('gainage au prorata d’une semaine en partie en pause, avec le nouveau seuil', () => {
    const input = withChange({ coreSessionsPerWeek: 5 });
    const evaluator = createEvaluator({
      ...input,
      pauses: [{ start: '2027-01-18', end: '2027-01-21' }],
    });
    // 3 jours actifs : ⌈5 × 3 / 7⌉ = 3.
    expect(evaluator.weeklyRequirement('core', '2027-01-18')).toEqual({ due: true, target: 3 });
  });

  it('jokers sucrés : l’allocation de chaque semaine suit son seuil', () => {
    const input = withChange({ sugarJokersPerWeek: 1 });
    const jokers = [...check('2027-01-12', 'sugarJoker'), ...check('2027-01-13', 'sugarJoker')];
    const next = [...check('2027-01-19', 'sugarJoker'), ...check('2027-01-20', 'sugarJoker')];
    const evaluator = createEvaluator({ ...input, checkIns: [...jokers, ...next] });
    expect(evaluator.hasValidSugarJoker('2027-01-13')).toBe(true);
    expect(evaluator.hasValidSugarJoker('2027-01-19')).toBe(true);
    expect(evaluator.hasValidSugarJoker('2027-01-20')).toBe(false);
    expect(sugarJokersLeft(input, '2027-01-11')).toBe(2);
    expect(sugarJokersLeft(input, '2027-01-18')).toBe(1);
    expect(weekProgress(input, '2027-01-18').sugarJokersLeft).toBe(1);
  });

  it('monter le seuil de gainage ne casse pas une série déjà acquise', () => {
    const sessions = [
      ...check('2027-01-04', 'core'),
      ...check('2027-01-06', 'core'),
      ...check('2027-01-08', 'core'),
      ...check('2027-01-11', 'core'),
      ...check('2027-01-13', 'core'),
      ...check('2027-01-15', 'core'),
    ];
    const input = { ...withChange({ coreSessionsPerWeek: 4 }), checkIns: sessions };
    const state = computeStreaks(input, settledAfter('2027-01-17'));
    expect(state.habits.core.current).toBe(2);
  });
});

describe('modifier un seuil', () => {
  const next = { vegMealsPerDay: 2 as const, coreSessionsPerWeek: 4, sugarJokersPerWeek: 2 };

  it('avant le premier bilan : s’applique tout de suite, sans historique', () => {
    // Départ le lundi 4, on est le mardi 5 à 10 h : rien n’est encore arrêté.
    const settings = updateThresholds(base, next, '2027-01-05T09:00:00Z');
    expect(settings.coreSessionsPerWeek).toBe(4);
    expect(settings.thresholdChanges ?? []).toEqual([]);
  });

  it('ensuite : à partir du lundi suivant', () => {
    // Mercredi 13 janvier.
    const settings = updateThresholds(base, next, '2027-01-13T17:00:00Z');
    expect(settings.coreSessionsPerWeek).toBe(3);
    expect(settings.thresholdChanges).toEqual([{ from: '2027-01-18', ...next }]);
    expect(thresholdsOn(settings, '2027-01-17').coreSessionsPerWeek).toBe(3);
    expect(upcomingThresholds(settings).coreSessionsPerWeek).toBe(4);
  });

  it('dimanche soir : vaut dès le lendemain ; lundi matin : pour la semaine d’après', () => {
    const sunday = updateThresholds(base, next, '2027-01-17T22:30:00Z'); // dim. 23:30
    expect(sunday.thresholdChanges?.[0]?.from).toBe('2027-01-18');
    const monday = updateThresholds(base, next, '2027-01-17T23:30:00Z'); // lun. 00:30
    expect(monday.thresholdChanges?.[0]?.from).toBe('2027-01-25');
  });

  it('une deuxième modification la même semaine remplace la première', () => {
    const once = updateThresholds(base, next, '2027-01-13T17:00:00Z');
    const twice = updateThresholds(
      once,
      { ...next, coreSessionsPerWeek: 5 },
      '2027-01-14T17:00:00Z',
    );
    expect(twice.thresholdChanges).toEqual([
      { from: '2027-01-18', ...next, coreSessionsPerWeek: 5 },
    ]);
  });

  it('revenir à la valeur en vigueur annule le changement prévu', () => {
    const once = updateThresholds(base, next, '2027-01-13T17:00:00Z');
    const back = updateThresholds(
      once,
      { vegMealsPerDay: 2, coreSessionsPerWeek: 3, sugarJokersPerWeek: 2 },
      '2027-01-14T17:00:00Z',
    );
    expect(back.thresholdChanges).toEqual([]);
  });

  it('les changements déjà commencés restent dans l’historique', () => {
    const first = updateThresholds(base, next, '2027-01-13T17:00:00Z');
    const later = updateThresholds(
      first,
      { ...next, sugarJokersPerWeek: 1 },
      '2027-01-20T17:00:00Z',
    );
    expect(later.thresholdChanges).toEqual([
      { from: '2027-01-18', ...next },
      { from: '2027-01-25', ...next, sugarJokersPerWeek: 1 },
    ]);
    expect(thresholdsOn(later, '2027-01-20').sugarJokersPerWeek).toBe(2);
  });

  it('les autres réglages ne bougent pas', () => {
    const settings = updateThresholds({ ...base, coreDays: [2, 4] }, next, '2027-01-13T17:00:00Z');
    expect(settings.coreDays).toEqual([2, 4]);
    expect(settings.startDate).toBe('2027-01-04');
  });
});

describe('séries et seuil légumes', () => {
  it('passer à 1 repas fait compter les jours à un seul repas, seulement après le changement', () => {
    const input = {
      ...withChange({ vegMealsPerDay: 1 }),
      checkIns: [
        ...checkDays('2027-01-11', 7, ['vegLunch']),
        ...checkDays('2027-01-18', 3, ['vegLunch']),
      ],
    };
    const state = computeStreaks(input, settledAfter('2027-01-20'));
    expect(state.habits.veg.current).toBe(3);
  });
});
