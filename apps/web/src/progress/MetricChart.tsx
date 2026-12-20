import { daysBetween, type TrendSummary } from '@tonus/core';

const LEFT = 16;
const RIGHT = 304;
const TOP = 10;
const BOTTOM = 100;

/** Raw measurements in grey, the trend in blue, the latest point of the trend marked. */
export function MetricChart({ summary, label }: { summary: TrendSummary; label: string }) {
  const { points, line, from } = summary;
  const totalDays = Math.max(1, daysBetween(from, summary.to));
  const trendAt = (day: number) => (line ? line.intercept + line.slope * day : null);

  const values = [
    ...points.map((p) => p.value),
    ...[trendAt(0), trendAt(totalDays)].filter((v): v is number => v !== null),
  ];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pad = Math.max(0.3, (max - min) * 0.15);
  const top = max + pad;
  const span = max - min + 2 * pad;

  const x = (day: number) =>
    points.length === 1 ? (LEFT + RIGHT) / 2 : LEFT + (day / totalDays) * (RIGHT - LEFT);
  const y = (value: number) => TOP + ((top - value) / span) * (BOTTOM - TOP);

  const raw = points.map(
    (p) => `${x(daysBetween(from, p.date)).toFixed(1)},${y(p.value).toFixed(1)}`,
  );
  const start = trendAt(0);
  const end = trendAt(totalDays);
  const last = points[points.length - 1];

  return (
    <svg viewBox="0 0 320 112" width="100%" role="img" aria-label={label}>
      {[10, 55, 100].map((gridY) => (
        <line key={gridY} x1="12" y1={gridY} x2="308" y2={gridY} stroke="var(--divider)" />
      ))}
      {raw.length > 1 && (
        <polyline
          points={raw.join(' ')}
          fill="none"
          stroke="var(--unchecked)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {points.map((p) => (
        <circle
          key={p.date}
          cx={x(daysBetween(from, p.date))}
          cy={y(p.value)}
          r="2.5"
          fill="var(--unchecked)"
        />
      ))}
      {start !== null && end !== null && (
        <>
          <line
            x1={x(0)}
            y1={y(start)}
            x2={x(totalDays)}
            y2={y(end)}
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx={x(totalDays)}
            cy={y(end)}
            r="5"
            fill="var(--primary)"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        </>
      )}
      {start === null && last && (
        <circle
          cx={x(0)}
          cy={y(last.value)}
          r="5"
          fill="var(--primary)"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}
