/**
 * Weight and waist trend: raw measurements plus a least-squares line. The trend says more
 * than two raw values, which move a lot with hydration.
 */
import { addDays, daysBetween } from './dates';
import type { LocalDate, Weighing } from './types';

export type Metric = 'weightKg' | 'waistCm' | 'fatPct';

export interface MeasurePoint {
  date: LocalDate;
  value: number;
}

export interface Line {
  slope: number;
  intercept: number;
}

/** Least-squares fit of y = slope × x + intercept. Null with fewer than 2 distinct x. */
export function linearRegression(points: readonly { x: number; y: number }[]): Line | null {
  const n = points.length;
  if (n < 2) return null;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: meanY - slope * meanX };
}

/** One value per day for a metric (the last one entered that day), oldest first. */
export function measureSeries(weighings: readonly Weighing[], metric: Metric): MeasurePoint[] {
  const byDate = new Map<LocalDate, number>();
  for (const w of weighings) {
    const value = w[metric];
    if (value !== undefined) byDate.set(w.date, value);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));
}

export interface TrendSummary {
  /** Points shown, oldest first. */
  points: MeasurePoint[];
  /** Most recent value. */
  latest: MeasurePoint;
  /** Trend line over the points, x in days since `from`. Null with a single point. */
  line: Line | null;
  from: LocalDate;
  to: LocalDate;
  /** Change along the trend line between the first and last points. */
  change: number | null;
  /** Whole weeks covered by the points (at least 1). */
  weeks: number;
}

/** The last `weeks` weeks of a metric, up to `today`. Null when there is nothing to show. */
export function trendSummary(
  weighings: readonly Weighing[],
  metric: Metric,
  today: LocalDate,
  weeks = 8,
): TrendSummary | null {
  const windowStart = addDays(today, -(weeks * 7 - 1));
  const points = measureSeries(weighings, metric).filter(
    (p) => p.date >= windowStart && p.date <= today,
  );
  const first = points[0];
  const latest = points[points.length - 1];
  if (!first || !latest) return null;
  const line = linearRegression(
    points.map((p) => ({ x: daysBetween(first.date, p.date), y: p.value })),
  );
  const span = daysBetween(first.date, latest.date);
  return {
    points,
    latest,
    line,
    from: first.date,
    to: latest.date,
    change: line ? line.slope * span : null,
    weeks: Math.max(1, Math.round(span / 7)),
  };
}
