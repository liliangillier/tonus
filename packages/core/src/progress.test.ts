import { describe, expect, it } from 'vitest';
import { dayProgress, weekProgress } from './progress';
import { DAILY_ITEMS, check, makeInput, weighing } from './test-helpers';

// Réglages par défaut : gainage prévu lundi, mercredi, vendredi ; pesée le lundi.

describe("anneau de l'écran Aujourd'hui", () => {
  it('un jour sans gainage ni pesée compte 4 cases', () => {
    const progress = dayProgress(
      makeInput({ checkIns: check('2027-01-05', 'noSnack') }),
      '2027-01-05',
    );
    expect(progress.total).toBe(4);
    expect(progress.done).toBe(1);
    expect(progress.items.map((i) => i.id)).toEqual([
      'vegLunch',
      'vegDinner',
      'noSnack',
      'noSugar',
    ]);
  });

  it('un jour de gainage compte 5 cases', () => {
    const progress = dayProgress(
      makeInput({ checkIns: check('2027-01-06', 'core') }),
      '2027-01-06',
    );
    expect(progress.total).toBe(5);
    expect(progress.done).toBe(1);
  });

  it('un jour de gainage et de pesée compte 6 cases', () => {
    const input = makeInput({
      checkIns: check('2027-01-04', DAILY_ITEMS),
      weighings: [weighing('2027-01-04')],
    });
    expect(dayProgress(input, '2027-01-04')).toMatchObject({ total: 6, done: 5 });
  });

  it('le volley ne compte pas', () => {
    const progress = dayProgress(
      makeInput({ checkIns: check('2027-01-05', 'volley') }),
      '2027-01-05',
    );
    expect(progress).toMatchObject({ total: 4, done: 0 });
  });

  it('un joker sucré valide la case sucre, pas au-delà de 2 dans la semaine', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', 'sugarJoker'),
        ...check('2027-01-05', 'sugarJoker'),
        ...check('2027-01-06', 'sugarJoker'),
      ],
    });
    const noSugar = (date: string) =>
      dayProgress(input, date).items.find((i) => i.id === 'noSugar')?.done;
    expect(noSugar('2027-01-05')).toBe(true);
    expect(noSugar('2027-01-06')).toBe(false);
  });

  it('les réglages décident des jours de gainage et de pesée', () => {
    const input = makeInput({ settings: { coreDays: [2], weighInDay: 2 } });
    expect(dayProgress(input, '2027-01-05').total).toBe(6);
    expect(dayProgress(input, '2027-01-04').total).toBe(4);
  });
});

describe('objectifs de la semaine', () => {
  it('compte les séances de gainage, la pesée, le défi légume et les jokers sucrés', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', 'core'),
        ...check('2027-01-06', 'core'),
        ...check('2027-01-07', ['vegChallenge', 'sugarJoker', 'volley']),
      ],
    });
    expect(weekProgress(input, '2027-01-08')).toEqual({
      weekStart: '2027-01-04',
      core: { done: 2, target: 3 },
      weighIn: { done: false, due: true },
      vegChallenge: { done: true, due: true },
      sugarJokersLeft: 1,
      volley: 1,
    });
  });

  it('semaine en partie en pause : gainage au prorata, pesée non due sous 4 jours actifs', () => {
    const input = makeInput({ pauses: [{ start: '2027-01-07', end: '2027-01-10' }] }); // 3 jours actifs
    const week = weekProgress(input, '2027-01-04');
    expect(week.core.target).toBe(2);
    expect(week.weighIn.due).toBe(false);
    expect(week.vegChallenge.due).toBe(false);
  });

  it('semaine entièrement en pause : aucun objectif', () => {
    const input = makeInput({ pauses: [{ start: '2027-01-04', end: '2027-01-10' }] });
    expect(weekProgress(input, '2027-01-06').core.target).toBeNull();
  });
});
