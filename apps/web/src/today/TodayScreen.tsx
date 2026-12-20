import {
  addDays,
  APP_TIME_ZONE,
  computeStreaks,
  createEvaluator,
  dayProgress,
  editableDays,
  isoWeekday,
  lastSettledDay,
  liveStreak,
  startOfWeek,
  suggestNextSession,
  thresholdsOn,
  weekProgress,
  type CheckItem,
  type LocalDate,
  type SessionType,
} from '@tonus/core';
import { useMemo, useState, type ReactNode } from 'react';
import { isRodage } from '../data/launch';
import { setCheck, useCoreInput, useSessions } from '../data/store';
import { CandyIcon, GearIcon, PlayIcon, ShieldIcon } from '../ui/icons';
import { formatDecimal } from '../ui/numbers';
import { WeighingSheet } from '../weighing/WeighingSheet';
import { CheckRow } from './CheckRow';
import { ProgressRing } from './ProgressRing';

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

const streakText = (n: number) =>
  n === 0 ? 'Pas encore de série' : `Série de ${plural(n, 'jour')}`;

function dateLabel(date: LocalDate) {
  const label = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function TodayScreen({
  now,
  onStartTraining,
  onOpenSettings,
  children,
}: {
  now: Date;
  onStartTraining: (session: SessionType) => void;
  onOpenSettings?: () => void;
  children?: ReactNode;
}) {
  const input = useCoreInput();
  const sessions = useSessions();
  const days = editableDays(now);
  const today = days[days.length - 1] ?? '';
  // The catch-up day chosen, if any. It only applies while that very day is still
  // "yesterday before noon": at noon, and on any later morning, the screen opens on today.
  const [chosenYesterday, setChosenYesterday] = useState<LocalDate | null>(null);
  const [weighing, setWeighing] = useState(false);
  const isYesterday = days.length > 1 && chosenYesterday === days[0];
  const date: LocalDate = isYesterday ? (chosenYesterday ?? today) : today;

  const settledDay = lastSettledDay(now);
  // computeStreaks only depends on `now` through the last settled day: recompute when it
  // changes, using an instant (the next day, early afternoon) that settles exactly that day.
  const streaks = useMemo(
    () => (input ? computeStreaks(input, `${addDays(settledDay, 1)}T12:00:00Z`) : undefined),
    [input, settledDay],
  );
  const evaluator = useMemo(() => (input ? createEvaluator(input) : undefined), [input]);

  if (!input || !streaks || !evaluator) return null;

  const { index } = evaluator;
  const ring = dayProgress(input, date);
  const week = weekProgress(input, date);
  const perWeek = thresholdsOn(input.settings, date).sugarJokersPerWeek;
  const live = (habit: 'veg' | 'noSnack' | 'noSugar') =>
    liveStreak(evaluator, streaks, habit, date);

  const toggle = (item: CheckItem) => () => void setCheck(date, item, !index.isChecked(date, item));

  const sugarJokerUsed = index.isChecked(date, 'sugarJoker');
  const noSugarDone = evaluator.isDailyValidated('noSugar', date);
  const challengeHere = index.isChecked(date, 'vegChallenge');
  const coreTarget = week.core.target;
  const corePlanned = input.settings.coreDays.includes(isoWeekday(date));
  const suggested = suggestNextSession(sessions ?? [], date);
  const weekStart = startOfWeek(date);
  const lastWeighing = [...input.weighings]
    .filter((w) => w.date >= weekStart && w.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const weighInSub = week.weighIn.done
    ? `Faite cette semaine${
        lastWeighing?.weightKg !== undefined && lastWeighing.waistCm !== undefined
          ? ` · ${formatDecimal(lastWeighing.weightKg)} kg · ${formatDecimal(lastWeighing.waistCm)} cm`
          : ''
      }`
    : !week.weighIn.due
      ? 'Semaine en pause'
      : isoWeekday(date) === input.settings.weighInDay
        ? 'C’est le jour : le matin à jeun'
        : 'Une fois par semaine, d’ici dimanche';

  return (
    <main className="screen">
      <header className="screen-header screen-header-row today-header">
        <div>
          <span className="overline">{dateLabel(date)}</span>
          <h1>{isYesterday ? 'Hier' : 'Aujourd’hui'}</h1>
        </div>
        {onOpenSettings && (
          <button
            type="button"
            className="icon-button"
            aria-label="Réglages"
            onClick={onOpenSettings}
          >
            <GearIcon />
          </button>
        )}
      </header>

      {isRodage(today) && (
        <p className="rodage" role="note">
          <strong>Rodage</strong> · les pointages de décembre seront effacés le 1er janvier, les
          séries démarrent ce jour-là. Pesées, séances et réglages sont gardés.
        </p>
      )}

      {days.length > 1 && (
        <div className="segmented" role="group" aria-label="Jour à pointer">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === date}
              onClick={() => setChosenYesterday(d === today ? null : d)}
            >
              {d === today ? 'Aujourd’hui' : 'Hier, jusqu’à midi'}
            </button>
          ))}
        </div>
      )}

      <section className="card summary" aria-label="Résumé du jour">
        <ProgressRing done={ring.done} total={ring.total} />
        <div className="summary-text">
          <span className="summary-title">{isYesterday ? 'Rattrapage' : 'Journée en cours'}</span>
          <span className="row-sub">{isYesterday ? 'Bilan à midi' : 'Bilan demain à midi'}</span>
          <span className="summary-stats">
            <span>
              <ShieldIcon />
              <strong>{streaks.jokers}</strong> {streaks.jokers > 1 ? 'jokers' : 'joker'} série
            </span>
            <span>
              <CandyIcon />
              <strong>
                {week.sugarJokersLeft}/{perWeek}
              </strong>{' '}
              sucrés
            </span>
          </span>
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Alimentation</h2>
        <div className="card">
          <CheckRow
            label="Légumes au déjeuner"
            sub={streakText(live('veg'))}
            checked={index.isChecked(date, 'vegLunch')}
            onToggle={toggle('vegLunch')}
          />
          <CheckRow
            label="Légumes au dîner"
            sub="Une demi-assiette de légumes"
            checked={index.isChecked(date, 'vegDinner')}
            onToggle={toggle('vegDinner')}
          />
          <CheckRow
            label="Pas de grignotage imprévu"
            sub={streakText(live('noSnack'))}
            checked={index.isChecked(date, 'noSnack')}
            onToggle={toggle('noSnack')}
          />
          <CheckRow
            label="Pas de sucre"
            sub={
              sugarJokerUsed && evaluator.hasValidSugarJoker(date)
                ? 'Validé avec un joker sucré'
                : live('noSugar') > 0
                  ? streakText(live('noSugar'))
                  : 'Un écart prévu ? Utilise un joker'
            }
            checked={noSugarDone}
            onToggle={toggle('noSugar')}
            trailing={
              <button
                type="button"
                className="pill pill-sugar"
                aria-pressed={sugarJokerUsed}
                disabled={!sugarJokerUsed && week.sugarJokersLeft === 0}
                onClick={toggle('sugarJoker')}
              >
                {sugarJokerUsed ? 'Joker utilisé' : 'Joker'}
              </button>
            }
          />
          <CheckRow
            label="Défi légume"
            sub={
              week.vegChallenge.done
                ? 'Fait cette semaine'
                : 'Un légume jamais cuisiné, d’ici dimanche'
            }
            checked={week.vegChallenge.done}
            // Done another day of the week: untick it on that day, not here.
            disabled={week.vegChallenge.done && !challengeHere}
            onToggle={toggle('vegChallenge')}
          />
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Sport</h2>
        <div className="card">
          <CheckRow
            label={`Gainage · séance ${suggested}`}
            sub={
              coreTarget === null
                ? 'Semaine en pause'
                : `${week.core.done}/${coreTarget} cette semaine${corePlanned ? ' · prévu aujourd’hui' : ''}`
            }
            checked={index.isChecked(date, 'core')}
            onToggle={toggle('core')}
            trailing={
              !isYesterday && (
                <button
                  type="button"
                  className="pill pill-primary"
                  onClick={() => onStartTraining(suggested)}
                >
                  <PlayIcon />
                  Démarrer
                </button>
              )
            }
          />
          <CheckRow
            label="Volley"
            sub={week.volley > 0 ? `${week.volley} fois cette semaine` : 'Entraînement ou match'}
            checked={index.isChecked(date, 'volley')}
            onToggle={toggle('volley')}
          />
        </div>
      </section>

      <section className="group">
        <h2 className="group-title">Mesures</h2>
        <div className="card">
          <CheckRow
            label="Pesée et tour de taille"
            sub={weighInSub}
            checked={week.weighIn.done}
            onToggle={() => setWeighing(true)}
          />
        </div>
      </section>

      {children}

      {weighing && (
        <WeighingSheet
          date={date}
          dateLabel={isYesterday ? 'Hier' : 'Aujourd’hui'}
          existing={input.weighings.find((w) => w.date === date)}
          onClose={() => setWeighing(false)}
        />
      )}
    </main>
  );
}
