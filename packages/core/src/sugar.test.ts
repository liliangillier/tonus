import { describe, expect, it } from 'vitest';
import { sugarJokersLeft } from './sugar';
import { check, makeInput } from './test-helpers';

describe('jokers sucrés', () => {
  it('2 jokers par semaine au départ', () => {
    expect(sugarJokersLeft(makeInput(), '2027-01-06')).toBe(2);
  });

  it('chaque joker déclaré en retire un, sans descendre sous 0', () => {
    const one = makeInput({ checkIns: check('2027-01-04', 'sugarJoker') });
    expect(sugarJokersLeft(one, '2027-01-06')).toBe(1);
    const three = makeInput({
      checkIns: [
        ...check('2027-01-04', 'sugarJoker'),
        ...check('2027-01-05', 'sugarJoker'),
        ...check('2027-01-06', 'sugarJoker'),
      ],
    });
    expect(sugarJokersLeft(three, '2027-01-06')).toBe(0);
  });

  it('remis à 2 le lundi', () => {
    const input = makeInput({
      checkIns: [...check('2027-01-09', 'sugarJoker'), ...check('2027-01-10', 'sugarJoker')],
    });
    expect(sugarJokersLeft(input, '2027-01-10')).toBe(0);
    expect(sugarJokersLeft(input, '2027-01-11')).toBe(2);
  });

  it('non cumulables : une semaine sans joker ne donne pas 4 jokers la suivante', () => {
    expect(sugarJokersLeft(makeInput(), '2027-01-11')).toBe(2);
  });

  it('un joker décoché est rendu', () => {
    const input = makeInput({
      checkIns: [
        ...check('2027-01-04', 'sugarJoker', '2027-01-04T12:00:00Z', true),
        ...check('2027-01-04', 'sugarJoker', '2027-01-04T13:00:00Z', false),
      ],
    });
    expect(sugarJokersLeft(input, '2027-01-04')).toBe(2);
  });

  it('le nombre par semaine est réglable', () => {
    const input = makeInput({ settings: { sugarJokersPerWeek: 3 } });
    expect(sugarJokersLeft(input, '2027-01-04')).toBe(3);
  });
});
