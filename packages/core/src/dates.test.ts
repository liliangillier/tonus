import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, endOfWeek, isoWeekday, parisDateTime, startOfWeek } from './dates';

describe('parisDateTime : heure locale de Paris', () => {
  it('23:59 le 31 décembre est encore le 31', () => {
    expect(parisDateTime('2026-12-31T22:59:00Z')).toEqual({
      date: '2026-12-31',
      minutes: 23 * 60 + 59,
    });
  });

  it('minuit bascule au 1er janvier', () => {
    expect(parisDateTime('2026-12-31T23:00:00Z')).toEqual({ date: '2027-01-01', minutes: 0 });
  });

  it("passage à l'heure d'été (28 mars 2027) : UTC+1 avant, UTC+2 après", () => {
    expect(parisDateTime('2027-03-28T00:30:00Z')).toEqual({ date: '2027-03-28', minutes: 90 });
    expect(parisDateTime('2027-03-28T10:00:00Z')).toEqual({ date: '2027-03-28', minutes: 12 * 60 });
  });

  it("retour à l'heure d'hiver (31 octobre 2027) : 02:30 existe deux fois", () => {
    expect(parisDateTime('2027-10-31T00:30:00Z')).toEqual({ date: '2027-10-31', minutes: 150 });
    expect(parisDateTime('2027-10-31T01:30:00Z')).toEqual({ date: '2027-10-31', minutes: 150 });
  });

  it('accepte une Date ou un nombre de millisecondes', () => {
    const instant = Date.parse('2027-06-15T20:00:00Z');
    expect(parisDateTime(instant)).toEqual({ date: '2027-06-15', minutes: 22 * 60 });
    expect(parisDateTime(new Date(instant))).toEqual({ date: '2027-06-15', minutes: 22 * 60 });
  });

  it('refuse un instant invalide', () => {
    expect(() => parisDateTime('pas une date')).toThrow();
  });
});

describe('calendrier', () => {
  it('ajoute des jours en changeant de mois, d’année et en année bissextile', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it("un jour de changement d'heure compte pour un seul jour", () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2);
  });

  it('numérote les jours du lundi (1) au dimanche (7)', () => {
    expect(isoWeekday('2027-01-01')).toBe(5);
    expect(isoWeekday('2027-01-04')).toBe(1);
    expect(isoWeekday('2027-01-10')).toBe(7);
  });

  it('une semaine va du lundi au dimanche, même à cheval sur deux mois ou deux années', () => {
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
    expect(endOfWeek('2027-01-01')).toBe('2027-01-03');
    expect(startOfWeek('2027-06-03')).toBe('2027-05-31');
    expect(endOfWeek('2027-05-31')).toBe('2027-06-06');
    expect(startOfWeek('2027-01-04')).toBe('2027-01-04');
    expect(startOfWeek('2027-01-10')).toBe('2027-01-04');
  });

  it('refuse une date locale mal formée', () => {
    expect(() => addDays('2027-1-4', 1)).toThrow();
  });
});
