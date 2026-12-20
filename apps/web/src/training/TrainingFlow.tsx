import {
  APP_TIME_ZONE,
  DEFAULT_TIMING,
  SESSIONS,
  buildSessionPlan,
  getExercise,
  nextTargets,
  planDurationSec,
  startOfWeek,
  startTargetsFor,
  suggestNextSession,
  todayInParis,
  type CompletedSession,
  type SessionType,
} from '@tonus/core';
import { useCallback, useState } from 'react';
import {
  saveCompletedSession,
  saveTrainingStart,
  useSessions,
  useTrainingStart,
} from '../data/store';
import { PlayIcon } from '../ui/icons';
import { unlockAudio } from './cues';
import { targetShort } from './format';
import { toCompletedSession, type RunnerState } from './runner';
import { SessionRunner } from './SessionRunner';

export type TrainingRoute =
  | { view: 'home' }
  | { view: 'setup'; session: SessionType }
  | { view: 'run'; session: SessionType; targets: Record<string, number> }
  | { view: 'done'; session: SessionType; completed: CompletedSession };

const SESSION_TYPES: SessionType[] = ['A', 'B', 'C'];

const BackIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

function dayLabel(date: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));
}

function TrainingHome({ onOpen }: { onOpen: (session: SessionType) => void }) {
  const sessions = useSessions();
  if (!sessions) return null;
  const today = todayInParis(new Date());
  const suggested = suggestNextSession(sessions, today);
  const thisWeek = sessions.filter((s) => startOfWeek(s.date) === startOfWeek(today)).length;

  return (
    <main className="screen">
      <header className="screen-header">
        <span className="overline">
          {thisWeek} séance{thisWeek > 1 ? 's' : ''} cette semaine
        </span>
        <h1>Entraînement</h1>
      </header>
      <section className="group">
        <h2 className="group-title">Séances de gainage</h2>
        <div className="card">
          {SESSION_TYPES.map((type) => {
            const last = sessions
              .filter((s) => s.session === type)
              .sort((a, b) => b.date.localeCompare(a.date))[0];
            return (
              <div className="row" key={type}>
                <button type="button" className="row-toggle" onClick={() => onOpen(type)}>
                  <span
                    className={type === suggested ? 'session-letter suggested' : 'session-letter'}
                  >
                    {type}
                  </span>
                  <span className="row-text">
                    <span className="row-label">
                      {SESSIONS[type].name}
                      {type === suggested && <span className="badge badge-inline">Proposée</span>}
                    </span>{' '}
                    <span className="row-sub">
                      {SESSIONS[type].exercises.map((id) => getExercise(id).name).join(', ')}
                    </span>{' '}
                    <span className="row-sub">
                      {last ? `Dernière : ${dayLabel(last.date)}` : 'Jamais faite'}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

function SessionSetup({
  session,
  onBack,
  onStart,
}: {
  session: SessionType;
  onBack: () => void;
  onStart: (targets: Record<string, number>) => void;
}) {
  const sessions = useSessions();
  const stored = useTrainingStart();
  const [edits, setEdits] = useState<Record<string, number>>({});
  if (!sessions || !stored) return null;

  const firstTime = !sessions.some((s) => s.session === session);
  const base = nextTargets(sessions, session, startTargetsFor(session, stored));
  const targets = { ...base, ...edits };
  const minutes = Math.round(planDurationSec(buildSessionPlan(session, targets)) / 60);

  const adjust = (id: string, delta: number) => {
    const exercise = getExercise(id);
    const step = exercise.format === 'hold' ? 5 : 1;
    const value = Math.max(step, (targets[id] ?? exercise.defaultTarget) + delta * step);
    setEdits({ ...edits, [id]: value });
  };

  const start = () => {
    unlockAudio(); // Sound is only allowed after a tap.
    if (firstTime) void saveTrainingStart(targets);
    onStart(targets);
  };

  return (
    <main className="screen screen-with-action">
      <header className="screen-header screen-header-row">
        <button type="button" className="icon-button" aria-label="Retour" onClick={onBack}>
          <BackIcon />
        </button>
        <div>
          <span className="overline">
            {DEFAULT_TIMING.rounds} tours · environ {minutes} min
          </span>
          <h1>{SESSIONS[session].name}</h1>
        </div>
      </header>

      {firstTime && (
        <p className="hint">
          Première séance {session} : règle tes valeurs de départ. Ensuite, elles progressent toutes
          seules.
        </p>
      )}

      <section className="group">
        <h2 className="group-title">Exercices</h2>
        <div className="card">
          {SESSIONS[session].exercises.map((id) => {
            const exercise = getExercise(id);
            const value = targets[id] ?? exercise.defaultTarget;
            return (
              <div className="row row-static" key={id}>
                <span className="row-text">
                  <span className="row-label">{exercise.name}</span>
                  <span className="row-sub">{exercise.cues[0]}</span>
                </span>
                {firstTime ? (
                  <span className="stepper">
                    <button
                      type="button"
                      aria-label={`Moins pour ${exercise.name}`}
                      onClick={() => adjust(id, -1)}
                    >
                      −
                    </button>
                    <span>{targetShort(exercise, value)}</span>
                    <button
                      type="button"
                      aria-label={`Plus pour ${exercise.name}`}
                      onClick={() => adjust(id, 1)}
                    >
                      +
                    </button>
                  </span>
                ) : (
                  <span className="row-value">{targetShort(exercise, value)}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <p className="hint">
        Pose le téléphone au sol : la séance s’enchaîne toute seule, avec bips et vibrations. Touche
        seulement « Réussi » ou « Trop dur » après chaque exercice.
      </p>

      <div className="bottom-action">
        <button type="button" className="button button-primary" onClick={start}>
          <PlayIcon />
          Démarrer la séance
        </button>
      </div>
    </main>
  );
}

function SessionDone({
  session,
  completed,
  onClose,
}: {
  session: SessionType;
  completed: CompletedSession;
  onClose: () => void;
}) {
  const next = nextTargets([completed], session, startTargetsFor(session));
  return (
    <main className="screen screen-with-action">
      <header className="screen-header">
        <span className="overline">Gainage coché pour aujourd’hui</span>
        <h1>Séance terminée</h1>
      </header>
      <section className="group">
        <h2 className="group-title">À la prochaine séance {session}</h2>
        <div className="card">
          {completed.exercises.map((e) => {
            const exercise = getExercise(e.exerciseId);
            const value = next[e.exerciseId] ?? e.target;
            return (
              <div className="row row-static" key={e.exerciseId}>
                <span className="row-text">
                  <span className="row-label">{exercise.name}</span>
                  <span className="row-sub">
                    {value > e.target ? 'Tout réussi : ça progresse' : 'On garde la même valeur'}
                  </span>
                </span>
                <span className={value > e.target ? 'row-value up' : 'row-value'}>
                  {targetShort(exercise, value)}
                </span>
              </div>
            );
          })}
        </div>
      </section>
      <div className="bottom-action">
        <button type="button" className="button button-primary" onClick={onClose}>
          Retour à Aujourd’hui
        </button>
      </div>
    </main>
  );
}

export function TrainingFlow({
  route,
  onNavigate,
  onDone,
}: {
  route: TrainingRoute;
  onNavigate: (route: TrainingRoute) => void;
  onDone: () => void;
}) {
  const finish = useCallback(
    (session: SessionType, targets: Record<string, number>) => {
      let saved = false; // Save once, whatever React re-renders.
      return (state: RunnerState) => {
        if (saved) return;
        saved = true;
        const now = new Date();
        const completed = toCompletedSession(
          state,
          session,
          targets,
          todayInParis(now),
          now.toISOString(),
        );
        void saveCompletedSession(completed, now);
        onNavigate({ view: 'done', session, completed });
      };
    },
    [onNavigate],
  );

  switch (route.view) {
    case 'home':
      return <TrainingHome onOpen={(session) => onNavigate({ view: 'setup', session })} />;
    case 'setup':
      return (
        <SessionSetup
          session={route.session}
          onBack={() => onNavigate({ view: 'home' })}
          onStart={(targets) => onNavigate({ view: 'run', session: route.session, targets })}
        />
      );
    case 'run':
      return (
        <RunView
          route={route}
          finish={finish}
          onQuit={() => onNavigate({ view: 'setup', session: route.session })}
        />
      );
    case 'done':
      return <SessionDone session={route.session} completed={route.completed} onClose={onDone} />;
  }
}

function RunView({
  route,
  finish,
  onQuit,
}: {
  route: Extract<TrainingRoute, { view: 'run' }>;
  finish: (session: SessionType, targets: Record<string, number>) => (state: RunnerState) => void;
  onQuit: () => void;
}) {
  const [plan] = useState(() => buildSessionPlan(route.session, route.targets));
  const [onFinished] = useState(() => finish(route.session, route.targets));
  return (
    <SessionRunner
      session={route.session}
      plan={plan}
      targets={route.targets}
      onFinished={onFinished}
      onQuit={onQuit}
    />
  );
}
