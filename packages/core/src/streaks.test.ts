import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { createEvaluator } from './evaluate';
import { computeStreaks, liveStreak } from './streaks';
import {
  DAILY_ITEMS,
  VEG,
  check,
  checkDays,
  during,
  makeInput,
  settledAfter,
  weighing,
} from './test-helpers';
import type { CheckIn, HabitId, LocalDate } from './types';

// Le 4 janvier 2027 est un lundi : c'est la date de départ par défaut des tests.

const outcome = (state: ReturnType<typeof computeStreaks>, habit: HabitId, period: LocalDate) =>
  state.settlements.find((s) => s.habit === habit && s.period === period)?.outcome;

const jokerEvents = (state: ReturnType<typeof computeStreaks>, kind: 'earned' | 'used' | 'lost') =>
  state.jokerEvents.filter((e) => e.kind === kind);

/** Core sessions on Monday, Wednesday and Friday of each week. */
function coreWeeks(firstMonday: LocalDate, weeks: number): CheckIn[] {
  const result: CheckIn[] = [];
  for (let w = 0; w < weeks; w++) {
    for (const offset of [0, 2, 4])
      result.push(...check(addDays(firstMonday, 7 * w + offset), 'core'));
  }
  return result;
}

describe('séries quotidiennes', () => {
  it('avant le premier bilan, tout est à 0', () => {
    const state = computeStreaks(makeInput(), during('2027-01-04'));
    expect(state.habits.veg).toEqual({ current: 0, record: 0, cleanRun: 0 });
    expect(state.jokers).toBe(0);
    expect(state.settledThrough).toBeNull();
  });

  it('chaque jour validé ajoute 1 à la série', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 3, DAILY_ITEMS) });
    const state = computeStreaks(input, settledAfter('2027-01-06'));
    expect(state.habits.veg.current).toBe(3);
    expect(state.habits.noSnack.current).toBe(3);
    expect(state.habits.noSugar.current).toBe(3);
    expect(state.settledThrough).toBe('2027-01-06');
  });

  it('légumes : il faut le midi ET le soir', () => {
    const input = makeInput({ checkIns: check('2027-01-04', ['vegLunch', 'noSnack']) });
    const state = computeStreaks(input, settledAfter('2027-01-04'));
    expect(state.habits.veg.current).toBe(0);
    expect(state.habits.noSnack.current).toBe(1);
  });

  it('jour raté sans joker : série à 0, record conservé', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 5, VEG), ...checkDays('2027-01-10', 2, VEG)],
    });
    const state = computeStreaks(input, settledAfter('2027-01-11'));
    expect(outcome(state, 'veg', '2027-01-09')).toBe('missed');
    expect(state.habits.veg).toMatchObject({ current: 2, record: 5 });
  });

  it("le jour en cours n'est arrêté que le lendemain à midi (11:59 puis 12:01)", () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 3, VEG) });
    expect(computeStreaks(input, '2027-01-07T10:59:00Z').habits.veg.current).toBe(2);
    expect(computeStreaks(input, '2027-01-07T11:01:00Z').habits.veg.current).toBe(3);
  });

  it('rattrapage : la veille cochée à 11:59 compte, à 12:01 non', () => {
    const inTime = makeInput({
      checkIns: [...check('2027-01-04', VEG), ...check('2027-01-05', VEG, '2027-01-06T10:59:00Z')],
    });
    expect(computeStreaks(inTime, settledAfter('2027-01-05')).habits.veg.current).toBe(2);

    const late = makeInput({
      checkIns: [...check('2027-01-04', VEG), ...check('2027-01-05', VEG, '2027-01-06T11:01:00Z')],
    });
    expect(computeStreaks(late, settledAfter('2027-01-05')).habits.veg).toMatchObject({
      current: 0,
      record: 1,
    });
  });

  it('minuit : un pointage à 23:59 compte pour le jour, un pointage à 00:01 aussi (rattrapage)', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', VEG, '2027-01-04T22:59:00Z'),
        ...check('2027-01-05', VEG, '2027-01-05T23:01:00Z'),
      ],
    });
    expect(computeStreaks(input, settledAfter('2027-01-05')).habits.veg.current).toBe(2);
  });

  it("changement d'heure de mars : le jour de 23 h compte pour un jour, midi en UTC+2", () => {
    const input = makeInput({
      settings: { startDate: '2027-03-22' },
      checkIns: checkDays('2027-03-22', 8, VEG),
    });
    // 30 mars 12:30 à Paris (UTC+2) : le 29 est arrêté.
    expect(computeStreaks(input, '2027-03-30T10:30:00Z').habits.veg.current).toBe(8);
  });

  it("changement d'heure d'octobre : le jour de 25 h compte pour un jour, midi en UTC+1", () => {
    const input = makeInput({
      settings: { startDate: '2027-10-25' },
      checkIns: checkDays('2027-10-25', 7, VEG),
    });
    // 1er novembre 11:30 à Paris (UTC+1) : le 31 octobre n'est pas encore arrêté.
    expect(computeStreaks(input, '2027-11-01T10:30:00Z').habits.veg.current).toBe(6);
    expect(computeStreaks(input, '2027-11-01T11:30:00Z').habits.veg.current).toBe(7);
  });
});

describe('sucre et grignotage', () => {
  it('« pas de grignotage » et « pas de sucre » sont deux séries distinctes', () => {
    const input = makeInput({ checkIns: check('2027-01-04', 'noSnack') });
    const state = computeStreaks(input, settledAfter('2027-01-04'));
    expect(state.habits.noSnack.current).toBe(1);
    expect(state.habits.noSugar.current).toBe(0);
  });

  it('un joker sucré valide « pas de sucre » mais jamais « pas de grignotage »', () => {
    const input = makeInput({ checkIns: check('2027-01-04', 'sugarJoker') });
    const state = computeStreaks(input, settledAfter('2027-01-04'));
    expect(state.habits.noSugar.current).toBe(1);
    expect(state.habits.noSnack.current).toBe(0);
  });

  it('le 3e joker sucré de la semaine ne valide pas la journée', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 3, ['sugarJoker']) });
    const state = computeStreaks(input, settledAfter('2027-01-06'));
    expect(outcome(state, 'noSugar', '2027-01-06')).toBe('missed');
    expect(state.habits.noSugar).toMatchObject({ current: 0, record: 2 });
  });

  it('jokers sucrés remis à 2 le lundi : samedi, dimanche, lundi, mardi sont tous valides', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-09', 4, ['sugarJoker']) });
    const state = computeStreaks(input, settledAfter('2027-01-12'));
    expect(state.habits.noSugar.current).toBe(4);
  });

  it('jokers sucrés non cumulables : une semaine sans joker ne permet pas d’en prendre 3 la suivante', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-11', 3, ['sugarJoker']) });
    const state = computeStreaks(input, settledAfter('2027-01-13'));
    expect(state.habits.noSugar).toMatchObject({ current: 0, record: 2 });
  });
});

describe('jokers de série', () => {
  it('7 vrais jours validés d’affilée donnent 1 joker', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 7, VEG) });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(state.jokers).toBe(1);
    expect(state.habits.veg).toEqual({ current: 7, record: 7, cleanRun: 0 });
    expect(jokerEvents(state, 'earned')).toEqual([
      { date: '2027-01-10', habit: 'veg', kind: 'earned' },
    ]);
  });

  it('14 jours donnent 2 jokers', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 14, VEG) });
    expect(computeStreaks(input, settledAfter('2027-01-17')).jokers).toBe(2);
  });

  it('un jour raté consomme un joker : la série est conservée sans +1', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 7, VEG), ...check('2027-01-12', VEG)],
    });
    const state = computeStreaks(input, settledAfter('2027-01-12'));
    expect(outcome(state, 'veg', '2027-01-11')).toBe('saved');
    expect(state.habits.veg.current).toBe(8);
    expect(state.jokers).toBe(0);
    expect(jokerEvents(state, 'used')).toEqual([
      { date: '2027-01-11', habit: 'veg', kind: 'used' },
    ]);
  });

  it('un jour sauvé par un joker remet à 0 le compteur de gain : il faut 7 nouveaux vrais jours', () => {
    const checkIns = [...checkDays('2027-01-04', 7, VEG), ...checkDays('2027-01-12', 6, VEG)];
    const after6 = computeStreaks(makeInput({ checkIns }), settledAfter('2027-01-17'));
    expect(after6.jokers).toBe(0);
    expect(after6.habits.veg).toMatchObject({ current: 13, cleanRun: 6 });

    const after7 = computeStreaks(
      makeInput({ checkIns: [...checkIns, ...check('2027-01-18', VEG)] }),
      settledAfter('2027-01-18'),
    );
    expect(after7.jokers).toBe(1);
    expect(after7.habits.veg.current).toBe(14);
  });

  it('aucun joker n’est consommé pour une série déjà à 0', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 8, VEG) }); // noSnack jamais coché
    const state = computeStreaks(input, settledAfter('2027-01-11'));
    expect(state.jokers).toBe(1);
    expect(jokerEvents(state, 'used')).toEqual([]);
  });

  it('la réserve est commune et plafonnée à 3 : un joker gagné réserve pleine est perdu', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 14, DAILY_ITEMS) });
    const state = computeStreaks(input, settledAfter('2027-01-17'));
    expect(state.jokers).toBe(3);
    expect(jokerEvents(state, 'earned')).toHaveLength(6);
    expect(jokerEvents(state, 'lost')).toHaveLength(3);
  });

  it('joker gagné et consommé le même jour, réserve vide : la série est sauvée', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 7, VEG), ...checkDays('2027-01-04', 6, ['noSnack'])],
    });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(outcome(state, 'noSnack', '2027-01-10')).toBe('saved');
    expect(state.habits.noSnack.current).toBe(6);
    expect(state.jokers).toBe(0);
  });

  it('joker gagné et consommé le même jour, réserve pleine : rien n’est perdu', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 28, VEG), ...checkDays('2027-01-25', 6, ['noSnack'])],
    });
    const state = computeStreaks(input, settledAfter('2027-01-31'));
    expect(outcome(state, 'noSnack', '2027-01-31')).toBe('saved');
    expect(state.jokers).toBe(3);
    expect(jokerEvents(state, 'lost')).toEqual([]);
  });

  it('deux habitudes ratées le même jour avec un seul joker : la plus longue série est protégée', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-09', 5, VEG), ...checkDays('2027-01-04', 10, ['noSnack'])],
    });
    const state = computeStreaks(input, settledAfter('2027-01-14'));
    expect(outcome(state, 'noSnack', '2027-01-14')).toBe('saved');
    expect(outcome(state, 'veg', '2027-01-14')).toBe('missed');
    expect(state.habits.noSnack.current).toBe(10);
    expect(state.habits.veg).toMatchObject({ current: 0, record: 5 });
  });
});

describe('séries hebdomadaires', () => {
  it('3 séances de gainage : semaine réussie, arrêtée le lundi à 12:00', () => {
    const input = makeInput({ checkIns: coreWeeks('2027-01-04', 1) });
    expect(computeStreaks(input, '2027-01-11T10:59:00Z').habits.core.current).toBe(0);
    expect(computeStreaks(input, '2027-01-11T11:01:00Z').habits.core.current).toBe(1);
  });

  it('une séance du dimanche cochée le lundi à 11:59 compte, à 12:01 non', () => {
    const base = [...check('2027-01-04', 'core'), ...check('2027-01-06', 'core')];
    const inTime = makeInput({
      checkIns: [...base, ...check('2027-01-10', 'core', '2027-01-11T10:59:00Z')],
    });
    expect(computeStreaks(inTime, settledAfter('2027-01-10')).habits.core.current).toBe(1);
    const late = makeInput({
      checkIns: [...base, ...check('2027-01-10', 'core', '2027-01-11T11:01:00Z')],
    });
    expect(computeStreaks(late, settledAfter('2027-01-10')).habits.core.current).toBe(0);
  });

  it('2 séances seulement : semaine ratée', () => {
    const input = makeInput({
      checkIns: [...check('2027-01-04', 'core'), ...check('2027-01-06', 'core')],
    });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(outcome(state, 'core', '2027-01-04')).toBe('missed');
  });

  it('le volley ne compte pas comme séance de gainage', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', 'core'),
        ...check('2027-01-06', 'core'),
        ...check('2027-01-08', 'volley'),
      ],
    });
    expect(computeStreaks(input, settledAfter('2027-01-10')).habits.core.current).toBe(0);
  });

  it('pesée : il faut le poids et le tour de taille dans la semaine', () => {
    const full = makeInput({ weighings: [weighing('2027-01-06')] });
    expect(computeStreaks(full, settledAfter('2027-01-10')).habits.weighIn.current).toBe(1);
    const weightOnly = makeInput({
      weighings: [
        { date: '2027-01-06', weightKg: 80, source: 'manual', recordedAt: during('2027-01-06') },
      ],
    });
    expect(computeStreaks(weightOnly, settledAfter('2027-01-10')).habits.weighIn.current).toBe(0);
  });

  it('défi légume : une fois dans la semaine suffit', () => {
    const input = makeInput({ checkIns: check('2027-01-07', 'vegChallenge') });
    expect(computeStreaks(input, settledAfter('2027-01-10')).habits.vegChallenge.current).toBe(1);
  });

  it('semaine à cheval sur deux mois (31 mai → 6 juin)', () => {
    const input = makeInput({
      settings: { startDate: '2027-05-31' },
      checkIns: coreWeeks('2027-05-31', 1),
      weighings: [weighing('2027-06-01')],
    });
    const state = computeStreaks(input, settledAfter('2027-06-06'));
    expect(state.habits.core.current).toBe(1);
    expect(state.habits.weighIn.current).toBe(1);
  });

  it('4 vraies semaines réussies d’affilée donnent 1 joker', () => {
    const input = makeInput({ checkIns: coreWeeks('2027-01-04', 4) });
    const state = computeStreaks(input, settledAfter('2027-01-31'));
    expect(state.habits.core.current).toBe(4);
    expect(state.jokers).toBe(1);
    expect(jokerEvents(state, 'earned')).toEqual([
      { date: '2027-01-31', habit: 'core', kind: 'earned' },
    ]);
  });

  it('une semaine ratée consomme un joker comme un jour raté', () => {
    const input = makeInput({
      checkIns: [
        ...coreWeeks('2027-01-04', 4),
        ...check('2027-02-01', 'core'),
        ...check('2027-02-03', 'core'),
      ],
    });
    const state = computeStreaks(input, settledAfter('2027-02-07'));
    expect(outcome(state, 'core', '2027-02-01')).toBe('saved');
    expect(state.habits.core.current).toBe(4);
    expect(state.jokers).toBe(0);
  });

  it('une semaine sauvée remet le compteur de gain à 0 : il faut 4 nouvelles vraies semaines', () => {
    const weeks = [...coreWeeks('2027-01-04', 4), ...coreWeeks('2027-02-08', 3)];
    const after3 = computeStreaks(makeInput({ checkIns: weeks }), settledAfter('2027-02-28'));
    expect(after3.jokers).toBe(0);
    expect(after3.habits.core.current).toBe(7);
    const after4 = computeStreaks(
      makeInput({ checkIns: [...weeks, ...coreWeeks('2027-03-01', 1)] }),
      settledAfter('2027-03-07'),
    );
    expect(after4.jokers).toBe(1);
  });
});

describe('mode pause', () => {
  it('séries gelées pendant la pause, sans consommer de joker', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 7, VEG), ...check('2027-01-14', VEG)],
      pauses: [{ start: '2027-01-11', end: '2027-01-13' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-14'));
    expect(outcome(state, 'veg', '2027-01-11')).toBe('frozen');
    expect(state.habits.veg.current).toBe(8);
    expect(state.jokers).toBe(1);
  });

  it('la pause gèle aussi le compteur de gain de joker sans le remettre à 0', () => {
    const input = makeInput({
      checkIns: [...checkDays('2027-01-04', 6, VEG), ...check('2027-01-12', VEG)],
      pauses: [{ start: '2027-01-10', end: '2027-01-11' }],
    });
    expect(computeStreaks(input, settledAfter('2027-01-12')).jokers).toBe(1);
  });

  it('semaine en partie en pause : gainage au prorata, ⌈3 × 3 / 7⌉ = 2 séances', () => {
    const input = makeInput({
      checkIns: [...check('2027-01-04', 'core'), ...check('2027-01-05', 'core')],
      pauses: [{ start: '2027-01-07', end: '2027-01-10' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(state.habits.core.current).toBe(1);
  });

  it('5 jours actifs : ⌈3 × 5 / 7⌉ = 3 séances, pesée due', () => {
    const input = makeInput({
      checkIns: [...check('2027-01-04', 'core'), ...check('2027-01-06', 'core')],
      pauses: [{ start: '2027-01-09', end: '2027-01-10' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(outcome(state, 'core', '2027-01-04')).toBe('missed');
    expect(outcome(state, 'weighIn', '2027-01-04')).toBe('missed');
  });

  it('pesée et défi légume : dus avec 4 jours actifs, semaine gelée avec 3', () => {
    const four = makeInput({ pauses: [{ start: '2027-01-08', end: '2027-01-10' }] });
    expect(outcome(computeStreaks(four, settledAfter('2027-01-10')), 'weighIn', '2027-01-04')).toBe(
      'missed',
    );
    expect(
      outcome(computeStreaks(four, settledAfter('2027-01-10')), 'vegChallenge', '2027-01-04'),
    ).toBe('missed');

    const three = makeInput({ pauses: [{ start: '2027-01-07', end: '2027-01-10' }] });
    expect(
      outcome(computeStreaks(three, settledAfter('2027-01-10')), 'weighIn', '2027-01-04'),
    ).toBe('frozen');
    expect(
      outcome(computeStreaks(three, settledAfter('2027-01-10')), 'vegChallenge', '2027-01-04'),
    ).toBe('frozen');
  });

  it('pause à cheval sur deux semaines : chaque semaine a son propre prorata', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', 'core'),
        ...check('2027-01-05', 'core'), // semaine 1 : 3 jours actifs, 2 séances dues
        ...check('2027-01-13', 'core'),
        ...check('2027-01-15', 'core'), // semaine 2 : 5 jours actifs, 3 séances dues
      ],
      pauses: [{ start: '2027-01-07', end: '2027-01-12' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-17'));
    expect(outcome(state, 'core', '2027-01-04')).toBe('success');
    expect(outcome(state, 'core', '2027-01-11')).toBe('missed');
    expect(outcome(state, 'weighIn', '2027-01-04')).toBe('frozen');
    expect(outcome(state, 'weighIn', '2027-01-11')).toBe('missed');
    expect(state.habits.core).toMatchObject({ current: 0, record: 1 });
  });

  it('semaine entièrement en pause : gelée, même pour le gainage', () => {
    const input = makeInput({
      checkIns: coreWeeks('2027-01-04', 1),
      pauses: [{ start: '2027-01-11', end: '2027-01-17' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-17'));
    expect(outcome(state, 'core', '2027-01-11')).toBe('frozen');
    expect(state.habits.core.current).toBe(1);
  });

  it('les jours au-delà du quota de pause sont des jours normaux', () => {
    const checkIns = checkDays('2027-01-04', 7, VEG);
    const pauses = [{ start: '2027-01-11', end: '2027-01-25' }]; // 15 jours
    const capped = computeStreaks(makeInput({ checkIns, pauses }), settledAfter('2027-01-25'));
    expect(outcome(capped, 'veg', '2027-01-25')).toBe('saved');
    expect(capped.jokers).toBe(0);

    const larger = computeStreaks(
      makeInput({ checkIns, pauses, settings: { pauseDaysPerYear: 15 } }),
      settledAfter('2027-01-25'),
    );
    expect(outcome(larger, 'veg', '2027-01-25')).toBe('frozen');
    expect(larger.jokers).toBe(1);
  });
});

describe('série affichée en direct', () => {
  it('ajoute les jours validés pas encore arrêtés (veille avant midi et aujourd’hui)', () => {
    const input = makeInput({ checkIns: checkDays('2027-01-04', 4, VEG) });
    const now = '2027-01-07T09:00:00Z'; // jeudi 10:00 : arrêté jusqu'au mardi
    const state = computeStreaks(input, now);
    expect(state.habits.veg.current).toBe(2);
    expect(liveStreak(createEvaluator(input), state, 'veg', '2027-01-07')).toBe(4);
    expect(liveStreak(createEvaluator(input), state, 'veg', '2027-01-06')).toBe(3);
  });

  it('un jour pas encore coché n’ajoute rien, un jour de pause non plus', () => {
    const input = makeInput({
      checkIns: checkDays('2027-01-04', 2, VEG),
      pauses: [{ start: '2027-01-06', end: '2027-01-06' }],
    });
    const state = computeStreaks(input, settledAfter('2027-01-05'));
    expect(liveStreak(createEvaluator(input), state, 'veg', '2027-01-06')).toBe(2);
  });
});

describe('démarrage et habitudes désactivées', () => {
  it('démarrage un vendredi (1er janvier 2027) : la première semaine est au prorata', () => {
    const input = makeInput({
      settings: { startDate: '2027-01-01' },
      checkIns: [...check('2027-01-01', 'core'), ...check('2027-01-02', 'core')],
    });
    const state = computeStreaks(input, settledAfter('2027-01-03'));
    expect(state.habits.core.current).toBe(1);
    expect(outcome(state, 'weighIn', '2026-12-28')).toBe('frozen');
    expect(state.settlements.some((s) => s.period < '2027-01-01' && s.habit === 'veg')).toBe(false);
  });

  it('une habitude désactivée n’a pas de bilan et ne consomme pas de joker', () => {
    const input = makeInput({
      settings: { inactiveHabits: ['noSnack'] },
      checkIns: [...checkDays('2027-01-04', 7, VEG), ...checkDays('2027-01-04', 7, ['noSnack'])],
    });
    const state = computeStreaks(input, settledAfter('2027-01-10'));
    expect(state.settlements.some((s) => s.habit === 'noSnack')).toBe(false);
    expect(state.habits.noSnack.current).toBe(0);
    expect(state.jokers).toBe(1);
  });
});
