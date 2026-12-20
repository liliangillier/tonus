import { describe, expect, it } from 'vitest';
import { effectivePauseDays, pauseDaysLeft, pauseDaysUsed, validatePause } from './pause';

describe('mode pause : décompte des jours', () => {
  it('compte les jours de pause, bornes comprises', () => {
    expect(pauseDaysUsed([{ start: '2027-02-01', end: '2027-02-05' }], 2027)).toBe(5);
  });

  it('une pause à cheval sur deux années est décomptée sur chacune', () => {
    const pauses = [{ start: '2027-12-28', end: '2028-01-03' }];
    expect(pauseDaysUsed(pauses, 2027)).toBe(4);
    expect(pauseDaysUsed(pauses, 2028)).toBe(3);
  });

  it('le quota est remis à 14 le 1er janvier', () => {
    const pauses = [{ start: '2027-03-01', end: '2027-03-10' }];
    expect(pauseDaysLeft(pauses, 2027, 14)).toBe(4);
    expect(pauseDaysLeft(pauses, 2028, 14)).toBe(14);
  });

  it('des pauses qui se recouvrent ne comptent les jours communs qu’une fois', () => {
    const pauses = [
      { start: '2027-03-01', end: '2027-03-05' },
      { start: '2027-03-04', end: '2027-03-06' },
    ];
    expect(pauseDaysUsed(pauses, 2027)).toBe(6);
  });

  it('les jours au-delà du quota ne sont pas des jours de pause', () => {
    const days = effectivePauseDays([{ start: '2027-02-01', end: '2027-02-20' }], 14);
    expect(days.has('2027-02-14')).toBe(true);
    expect(days.has('2027-02-15')).toBe(false);
    expect(days.size).toBe(14);
  });

  it('le quota est réglable', () => {
    const days = effectivePauseDays([{ start: '2027-02-01', end: '2027-02-20' }], 20);
    expect(days.size).toBe(20);
  });
});

describe('mode pause : validation d’une nouvelle pause', () => {
  const morning = '2027-01-05T10:00:00Z'; // 11:00, la veille est encore modifiable

  it('accepte une pause qui commence la veille avant midi', () => {
    expect(validatePause({ start: '2027-01-04', end: '2027-01-06' }, [], 14, morning)).toBeNull();
  });

  it('refuse une pause qui commence avant la veille', () => {
    expect(validatePause({ start: '2027-01-03', end: '2027-01-06' }, [], 14, morning)).toBe(
      'startInPast',
    );
  });

  it('refuse une pause sur la veille après midi', () => {
    expect(
      validatePause({ start: '2027-01-04', end: '2027-01-06' }, [], 14, '2027-01-05T11:01:00Z'),
    ).toBe('startInPast');
  });

  it('refuse une fin avant le début', () => {
    expect(validatePause({ start: '2027-01-08', end: '2027-01-06' }, [], 14, morning)).toBe(
      'invalidRange',
    );
  });

  it('refuse une pause qui recouvre une pause existante', () => {
    const existing = [{ start: '2027-01-10', end: '2027-01-12' }];
    expect(validatePause({ start: '2027-01-12', end: '2027-01-14' }, existing, 14, morning)).toBe(
      'overlaps',
    );
  });

  it('refuse une pause qui dépasse le quota de l’année, accepte avec un quota plus grand', () => {
    const existing = [{ start: '2027-01-10', end: '2027-01-19' }]; // 10 jours
    const candidate = { start: '2027-02-01', end: '2027-02-05' }; // 5 jours
    expect(validatePause(candidate, existing, 14, morning)).toBe('exceedsAllowance');
    expect(validatePause(candidate, existing, 15, morning)).toBeNull();
  });

  it('vérifie le quota année par année pour une pause à cheval sur deux années', () => {
    const existing = [{ start: '2027-06-01', end: '2027-06-10' }]; // 10 jours en 2027
    const candidate = { start: '2027-12-25', end: '2028-01-05' }; // 7 jours en 2027, 5 en 2028
    expect(validatePause(candidate, existing, 14, morning)).toBe('exceedsAllowance');
    expect(validatePause(candidate, [], 14, morning)).toBeNull();
  });
});
