import { describe, expect, it } from 'vitest';
import {
  editableDays,
  indexCheckIns,
  isEditable,
  isRecordedInTime,
  lastSettledDay,
} from './catchup';
import { check } from './test-helpers';

describe('rattrapage : quels jours peut-on cocher ?', () => {
  it("le matin, on peut cocher aujourd'hui et la veille, pas l'avant-veille ni demain", () => {
    const now = '2027-01-05T10:00:00Z'; // 11:00 à Paris
    expect(isEditable('2027-01-05', now)).toBe(true);
    expect(isEditable('2027-01-04', now)).toBe(true);
    expect(isEditable('2027-01-03', now)).toBe(false);
    expect(isEditable('2027-01-06', now)).toBe(false);
    expect(editableDays(now)).toEqual(['2027-01-04', '2027-01-05']);
  });

  it('la veille est modifiable à 11:59, plus à 12:00 ni à 12:01', () => {
    expect(isEditable('2027-01-04', '2027-01-05T10:59:00Z')).toBe(true);
    expect(isEditable('2027-01-04', '2027-01-05T11:00:00Z')).toBe(false);
    expect(isEditable('2027-01-04', '2027-01-05T11:01:00Z')).toBe(false);
    expect(editableDays('2027-01-05T11:01:00Z')).toEqual(['2027-01-05']);
  });

  it('à minuit pile, la journée qui finit devient « la veille » et reste modifiable', () => {
    const now = '2026-12-31T23:00:00Z'; // 1er janvier 00:00 à Paris
    expect(editableDays(now)).toEqual(['2026-12-31', '2027-01-01']);
  });

  it("le lendemain du passage à l'heure d'été, midi se calcule en UTC+2", () => {
    expect(isEditable('2027-03-28', '2027-03-29T09:59:00Z')).toBe(true); // 11:59
    expect(isEditable('2027-03-28', '2027-03-29T10:01:00Z')).toBe(false); // 12:01
  });

  it("le lendemain du retour à l'heure d'hiver, midi se calcule en UTC+1", () => {
    expect(isEditable('2027-10-31', '2027-11-01T10:30:00Z')).toBe(true); // 11:30
    expect(isEditable('2027-10-31', '2027-11-01T11:01:00Z')).toBe(false); // 12:01
  });
});

describe('rattrapage : quel est le dernier jour arrêté ?', () => {
  it("avant midi, c'est l'avant-veille ; à partir de midi, la veille", () => {
    expect(lastSettledDay('2027-01-05T10:59:00Z')).toBe('2027-01-03');
    expect(lastSettledDay('2027-01-05T11:00:00Z')).toBe('2027-01-04');
    expect(lastSettledDay('2027-01-05T11:01:00Z')).toBe('2027-01-04');
  });

  it('à minuit, rien de nouveau n’est arrêté', () => {
    expect(lastSettledDay('2026-12-31T22:59:00Z')).toBe('2026-12-30');
    expect(lastSettledDay('2026-12-31T23:00:00Z')).toBe('2026-12-30');
  });
});

describe('rattrapage : quels pointages comptent ?', () => {
  it('un pointage saisi le jour même compte, jusqu’à 23:59', () => {
    expect(isRecordedInTime('2027-01-04', '2027-01-04T22:59:00Z')).toBe(true);
  });

  it('un pointage de la veille saisi après minuit puis jusqu’à 11:59 compte', () => {
    expect(isRecordedInTime('2027-01-04', '2027-01-04T23:01:00Z')).toBe(true); // 00:01
    expect(isRecordedInTime('2027-01-04', '2027-01-05T10:59:00Z')).toBe(true); // 11:59
  });

  it('un pointage saisi à 12:01 le lendemain ne compte pas', () => {
    expect(isRecordedInTime('2027-01-04', '2027-01-05T11:01:00Z')).toBe(false);
  });

  it('un pointage saisi avant le jour concerné ne compte pas', () => {
    expect(isRecordedInTime('2027-01-04', '2027-01-03T12:00:00Z')).toBe(false);
  });

  it('le dernier pointage saisi à temps l’emporte', () => {
    const index = indexCheckIns([
      ...check('2027-01-04', 'noSnack', '2027-01-04T12:00:00Z', true),
      ...check('2027-01-04', 'noSnack', '2027-01-04T20:00:00Z', false),
    ]);
    expect(index.isChecked('2027-01-04', 'noSnack')).toBe(false);
  });

  it('un décochage trop tardif ne change pas un jour arrêté', () => {
    const index = indexCheckIns([
      ...check('2027-01-04', 'noSnack', '2027-01-04T12:00:00Z', true),
      ...check('2027-01-04', 'noSnack', '2027-01-06T09:00:00Z', false),
    ]);
    expect(index.isChecked('2027-01-04', 'noSnack')).toBe(true);
  });

  it("l'ordre de la liste n'a pas d'importance, seule l'heure de saisie compte", () => {
    const index = indexCheckIns([
      ...check('2027-01-04', 'noSnack', '2027-01-04T20:00:00Z', false),
      ...check('2027-01-04', 'noSnack', '2027-01-04T12:00:00Z', true),
    ]);
    expect(index.isChecked('2027-01-04', 'noSnack')).toBe(false);
  });
});
