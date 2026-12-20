import { describe, expect, it } from 'vitest';
import { linearRegression, measureSeries, trendSummary } from './trend';
import type { Weighing } from './types';

const w = (date: string, weightKg?: number, waistCm?: number): Weighing => ({
  date,
  ...(weightKg !== undefined && { weightKg }),
  ...(waistCm !== undefined && { waistCm }),
  source: 'manual',
  recordedAt: `${date}T07:00:00Z`,
});

describe('régression linéaire', () => {
  it('retrouve exactement une droite', () => {
    const line = linearRegression([
      { x: 0, y: 80 },
      { x: 7, y: 79.3 },
      { x: 14, y: 78.6 },
    ]);
    expect(line?.slope).toBeCloseTo(-0.1);
    expect(line?.intercept).toBeCloseTo(80);
  });

  it('lisse le bruit : la pente suit la tendance, pas le dernier écart', () => {
    const line = linearRegression([
      { x: 0, y: 80 },
      { x: 1, y: 79 },
      { x: 2, y: 79.5 },
      { x: 3, y: 78.5 },
      { x: 4, y: 79.2 },
    ]);
    expect(line?.slope).toBeLessThan(0);
  });

  it('pas de tendance avec un seul point ou des x identiques', () => {
    expect(linearRegression([{ x: 0, y: 80 }])).toBeNull();
    expect(
      linearRegression([
        { x: 3, y: 80 },
        { x: 3, y: 81 },
      ]),
    ).toBeNull();
  });
});

describe('série de mesures', () => {
  it('une valeur par jour, la dernière saisie l’emporte, dans l’ordre chronologique', () => {
    const series = measureSeries(
      [w('2027-01-11', 79), w('2027-01-04', 80), w('2027-01-11', 78.8)],
      'weightKg',
    );
    expect(series).toEqual([
      { date: '2027-01-04', value: 80 },
      { date: '2027-01-11', value: 78.8 },
    ]);
  });

  it('ignore les pesées sans la mesure demandée', () => {
    expect(measureSeries([w('2027-01-04', 80), w('2027-01-11', undefined, 90)], 'waistCm')).toEqual(
      [{ date: '2027-01-11', value: 90 }],
    );
  });
});

describe('tendance sur 8 semaines', () => {
  const weighings = [
    w('2026-11-02', 82), // hors fenêtre
    w('2027-01-04', 80, 90),
    w('2027-01-11', 79.6, 89.5),
    w('2027-01-18', 79.4, 89.4),
    w('2027-01-25', 78.9, 89),
  ];

  it('garde les 8 dernières semaines, calcule la variation le long de la tendance', () => {
    const summary = trendSummary(weighings, 'weightKg', '2027-01-27');
    expect(summary?.points).toHaveLength(4);
    expect(summary?.latest).toEqual({ date: '2027-01-25', value: 78.9 });
    expect(summary?.weeks).toBe(3);
    expect(summary?.change).toBeCloseTo(-1.04, 1);
  });

  it('tour de taille sur les mêmes dates', () => {
    const summary = trendSummary(weighings, 'waistCm', '2027-01-27');
    expect(summary?.latest.value).toBe(89);
    expect(summary?.change).toBeLessThan(0);
  });

  it('une seule pesée : une valeur, pas encore de tendance', () => {
    const summary = trendSummary([w('2027-01-04', 80)], 'weightKg', '2027-01-05');
    expect(summary?.latest.value).toBe(80);
    expect(summary?.line).toBeNull();
    expect(summary?.change).toBeNull();
  });

  it('rien à montrer sans pesée', () => {
    expect(trendSummary([], 'weightKg', '2027-01-05')).toBeNull();
  });
});
