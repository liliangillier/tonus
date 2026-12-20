import {
  APP_TIME_ZONE,
  MAX_STREAK_JOKERS,
  computeStreaks,
  createEvaluator,
  exerciseProgress,
  liveStreak,
  todayInParis,
  trendSummary,
  type HabitId,
  type Metric,
} from '@tonus/core';
import { useMemo, useState } from 'react';
import { useCoreInput, useSessions } from '../data/store';
import { formatDecimal, formatSigned } from '../ui/numbers';
import { WeighingSheet } from '../weighing/WeighingSheet';
import { MetricChart } from './MetricChart';

const METRICS: { id: Extract<Metric, 'weightKg' | 'waistCm'>; label: string; unit: string }[] = [
  { id: 'weightKg', label: 'Poids', unit: 'kg' },
  { id: 'waistCm', label: 'Tour de taille', unit: 'cm' },
];

const STREAK_ROWS: { habit: HabitId; label: string; color: string; weekly: boolean }[] = [
  { habit: 'veg', label: 'Légumes', color: 'var(--success)', weekly: false },
  { habit: 'noSnack', label: 'Pas de grignotage', color: 'var(--success)', weekly: false },
  { habit: 'noSugar', label: 'Pas de sucre', color: 'var(--sugar)', weekly: false },
  { habit: 'core', label: 'Gainage', color: 'var(--primary)', weekly: true },
  { habit: 'weighIn', label: 'Pesée', color: 'var(--primary)', weekly: true },
  { habit: 'vegChallenge', label: 'Défi légume', color: 'var(--success)', weekly: true },
];

const FlameIcon = ({ color }: { color: string }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z" />
  </svg>
);

const TrendIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--primary)"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
  </svg>
);

const streakValue = (n: number, weekly: boolean) => (weekly ? `${n} sem.` : `${n} j`);

function longDate(date: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));
}

function shortDate(date: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));
}

export function ProgressScreen({ now }: { now: Date }) {
  const input = useCoreInput();
  const sessions = useSessions();
  const [metric, setMetric] = useState<(typeof METRICS)[number]['id']>('weightKg');
  const [entering, setEntering] = useState(false);
  const today = todayInParis(now);

  const streaks = useMemo(() => (input ? computeStreaks(input, now) : undefined), [input, now]);
  if (!input || !streaks || !sessions) return null;

  const evaluator = createEvaluator(input);
  const shown = METRICS.find((m) => m.id === metric) ?? METRICS[0]!;
  const summary = trendSummary(input.weighings, metric, today);
  const plank = exerciseProgress(sessions, 'plank');
  const todayWeighing = input.weighings.find((w) => w.date === today);
  const first = input.settings.startDate;

  return (
    <main className="screen">
      <header className="screen-header">
        <span className="overline">Depuis le {longDate(first)}</span>
        <h1>Progrès</h1>
      </header>

      <section className="card chart-card" aria-label="Poids et tour de taille">
        <div className="tabs" role="group" aria-label="Mesure affichée">
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === metric}
              onClick={() => setMetric(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        {summary ? (
          <>
            <div className="chart-head">
              <span className="chart-value">
                {formatDecimal(summary.latest.value)}
                <small> {shown.unit}</small>
              </span>
              {summary.change !== null && (
                <span className={summary.change <= 0 ? 'chart-delta down' : 'chart-delta'}>
                  {formatSigned(summary.change)} {shown.unit} en {summary.weeks} semaine
                  {summary.weeks > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <MetricChart
              summary={summary}
              label={`${shown.label} depuis le ${longDate(summary.from)}${
                summary.change === null
                  ? ''
                  : summary.change < 0
                    ? ', tendance à la baisse'
                    : summary.change > 0
                      ? ', tendance à la hausse'
                      : ', stable'
              }`}
            />
            <div className="chart-legend">
              <span>{shortDate(summary.from)}</span>
              <span>
                <span className="legend-line" />
                Tendance
              </span>
              <span>{shortDate(summary.to)}</span>
            </div>
            {summary.line === null && (
              <p className="hint">La tendance apparaît dès la deuxième pesée.</p>
            )}
          </>
        ) : (
          <p className="hint">Pas encore de pesée. Une par semaine suffit, le matin à jeun.</p>
        )}
        <button type="button" className="button button-secondary" onClick={() => setEntering(true)}>
          {todayWeighing ? 'Corriger la pesée du jour' : 'Saisir une pesée'}
        </button>
      </section>

      <section className="group">
        <div className="group-title-row">
          <h2 className="group-title">Séries</h2>
          <span>
            <strong>
              {streaks.jokers} joker{streaks.jokers > 1 ? 's' : ''}
            </strong>{' '}
            en réserve sur {MAX_STREAK_JOKERS}
          </span>
        </div>
        <div className="card">
          {STREAK_ROWS.map(({ habit, label, color, weekly }) => {
            const current =
              habit === 'veg' || habit === 'noSnack' || habit === 'noSugar'
                ? liveStreak(evaluator, streaks, habit, today)
                : streaks.habits[habit].current;
            const record = Math.max(streaks.habits[habit].record, current);
            return (
              <div className="row streak-row" key={habit}>
                <FlameIcon color={color} />
                <span className="streak-label">{label}</span>
                <span className="row-sub">record {streakValue(record, weekly)}</span>
                <span className="streak-value">{streakValue(current, weekly)}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card plank-card">
        <span className="plank-icon">
          <TrendIcon />
        </span>
        <span className="row-text">
          {plank ? (
            <>
              <span className="row-label">Planche : {plank.latest} s</span>
              <span className="row-sub">
                {plank.latest > plank.first
                  ? `+${plank.latest - plank.first} s depuis la première séance`
                  : 'Même temps qu’à la première séance'}{' '}
                · {sessions.length} séance{sessions.length > 1 ? 's' : ''} faite
                {sessions.length > 1 ? 's' : ''}
              </span>
            </>
          ) : (
            <>
              <span className="row-label">Planche</span>
              <span className="row-sub">
                Le temps de maintien s’affichera après la première séance.
              </span>
            </>
          )}
        </span>
      </section>

      {entering && (
        <WeighingSheet
          date={today}
          dateLabel="Aujourd’hui"
          existing={todayWeighing}
          onClose={() => setEntering(false)}
        />
      )}
    </main>
  );
}
