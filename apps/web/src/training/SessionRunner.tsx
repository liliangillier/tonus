import {
  DEFAULT_TIMING,
  PROGRESSION_STEP,
  SESSIONS,
  getExercise,
  type Exercise,
  type ExerciseResult,
  type PlanStep,
  type SessionType,
} from '@tonus/core';
import { useEffect, useMemo, useState } from 'react';
import { targetText } from './format';
import { Mannequin } from './Mannequin';
import type { RunnerState } from './runner';
import { useSessionRunner } from './useSessionRunner';
import { useWakeLock } from './useWakeLock';

const ROUNDS = DEFAULT_TIMING.rounds;

const CloseIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
const PauseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--ink)" aria-hidden="true">
    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
  </svg>
);
const ResumeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--primary)" aria-hidden="true">
    <path d="M8 5v14l11-7z" />
  </svg>
);
const CueIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--success)"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const WarningIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.5" />
  </svg>
);

const SIDE_LABEL = { left: 'côté gauche', right: 'côté droit' } as const;

/** "Noté : …" after a tap, saying what the next session of this type will ask. */
function feedbackMessage(
  exercise: Exercise,
  target: number,
  results: readonly (ExerciseResult | undefined)[],
  round: number,
  session: SessionType,
): string {
  if (results[round - 1] === 'tooHard') {
    return `Noté : on reste à ${targetText(exercise, target)} la prochaine fois`;
  }
  const allSucceeded = results.length === ROUNDS && results.every((r) => r === 'success');
  if (round === ROUNDS && allSucceeded) {
    const next = target + PROGRESSION_STEP[exercise.format];
    return `Noté : ${targetText(exercise, next)} à la prochaine séance ${session}`;
  }
  return 'Noté : réussi';
}

type WorkStep = Extract<PlanStep, { kind: 'work' }>;

function nextWork(plan: readonly PlanStep[], from: number, exerciseId: string, round: number) {
  return plan.find(
    (s, i): s is WorkStep =>
      i > from && s.kind === 'work' && (s.exerciseId !== exerciseId || s.round !== round),
  );
}

function stepLabel(step: PlanStep, waiting: boolean): string {
  switch (step.kind) {
    case 'prepare':
      return 'Prépare-toi';
    case 'switchSide':
      return `Change de côté · ${SIDE_LABEL[step.side]}`;
    case 'rest':
      return waiting ? 'Réussi ou trop dur ?' : 'Repos · ensuite';
    case 'roundRest':
      return waiting ? 'Réussi ou trop dur ?' : `Repos · tour ${step.round} sur ${ROUNDS}`;
    case 'work': {
      const kind = getExercise(step.exerciseId).format === 'hold' ? 'Maintien' : 'Répétitions';
      return step.side ? `${kind} · ${SIDE_LABEL[step.side]}` : kind;
    }
  }
}

export function SessionRunner({
  session,
  plan,
  targets,
  onFinished,
  onQuit,
}: {
  session: SessionType;
  plan: readonly PlanStep[];
  targets: Readonly<Record<string, number>>;
  onFinished: (state: RunnerState) => void;
  onQuit: () => void;
}) {
  const runner = useSessionRunner(plan);
  const { state, step, remaining, waiting, paused, reps } = runner;
  const [lastFeedback, setLastFeedback] = useState<{ exerciseId: string; round: number } | null>(
    null,
  );
  useWakeLock(!state.done);

  useEffect(() => {
    if (state.done) onFinished(state);
  }, [state, onFinished]);

  const exercises = SESSIONS[session].exercises;
  const shownId = step?.exerciseId ?? exercises[exercises.length - 1] ?? '';
  const exercise = getExercise(shownId);
  const round = step?.round ?? ROUNDS;
  const exerciseIndex = exercises.indexOf(shownId);

  // Progress bars: exercises done in this round, the current one partially.
  const progress = useMemo(
    () =>
      exercises.map((id, i) => {
        if (!step) return 1;
        if (i < exerciseIndex) return 1;
        if (i > exerciseIndex || step.kind !== 'work') return 0;
        const works = plan.filter(
          (s) => s.kind === 'work' && s.exerciseId === id && s.round === step.round,
        );
        const done = works.indexOf(step);
        const ratio = 1 - remaining / step.durationSec;
        return (done + Math.min(1, Math.max(0, ratio))) / works.length;
      }),
    [exercises, exerciseIndex, plan, step, remaining],
  );

  const giveFeedback = (result: ExerciseResult) => {
    const target =
      state.pending ??
      (step?.kind === 'work' ? { exerciseId: step.exerciseId, round: step.round } : null);
    runner.feedback(result);
    if (target) setLastFeedback(target);
  };

  const quit = () => {
    if (window.confirm('Quitter la séance ? Elle ne sera pas comptée.')) onQuit();
  };

  const pendingName = state.pending ? getExercise(state.pending.exerciseId).name : null;
  const following = step ? nextWork(plan, state.stepIndex, step.exerciseId, step.round) : undefined;
  let message: { text: string; done?: boolean };
  if (lastFeedback && !state.pending && step?.kind !== 'work') {
    const fb = getExercise(lastFeedback.exerciseId);
    message = {
      text: feedbackMessage(
        fb,
        targets[fb.id] ?? fb.defaultTarget,
        state.results[fb.id] ?? [],
        lastFeedback.round,
        session,
      ),
      done: true,
    };
  } else if (pendingName) {
    message = { text: `Comment s’est passé : ${pendingName} ?` };
  } else if (step?.kind === 'work') {
    message = following
      ? {
          text: `Ensuite : ${getExercise(following.exerciseId).name} · ${targetText(getExercise(following.exerciseId), following.target)}`,
        }
      : { text: 'Dernier exercice de la séance' };
  } else {
    message = {
      text: `${exercise.name} · ${targetText(exercise, targets[exercise.id] ?? exercise.defaultTarget)}`,
    };
  }

  const isRepsWork = step?.kind === 'work' && exercise.format === 'reps';

  return (
    <main className="session">
      <header className="session-header">
        <button type="button" className="icon-button" aria-label="Quitter la séance" onClick={quit}>
          <CloseIcon />
        </button>
        <div className="session-title">
          <h1>Gainage · séance {session}</h1>
          <span>
            Exercice {exerciseIndex + 1} sur {exercises.length} · tour {round} sur {ROUNDS}
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={paused ? 'Reprendre la séance' : 'Mettre en pause'}
          onClick={runner.togglePause}
        >
          {paused ? <ResumeIcon /> : <PauseIcon />}
        </button>
      </header>

      <div className="session-progress" aria-hidden="true">
        {progress.map((value, i) => (
          <div key={exercises[i]}>
            <div style={{ width: `${Math.round(value * 100)}%` }} />
          </div>
        ))}
      </div>

      <section className="session-card">
        <div className="session-card-head">
          <h2>{exercise.name}</h2>
          <span className="badge">
            {exercise.format === 'reps'
              ? '2 s aller · 2 s retour'
              : exercise.perSide
                ? 'Maintien par côté'
                : 'Maintien'}
          </span>
        </div>
        <div className="session-figure">
          <Mannequin
            pose={exercise.pose}
            mirrored={step?.kind === 'work' && step.side === 'right'}
            label={exercise.description}
          />
        </div>
        <div className="session-legend">
          <span>
            <span className="dot" style={{ background: 'var(--success)' }} />
            Zone à contracter
          </span>
          {exercise.pose.moving && (
            <span>
              <span className="dot" style={{ background: 'var(--primary)' }} />
              Membres qui bougent
            </span>
          )}
        </div>
        <div className="session-counter" aria-live="polite">
          <span className="session-counter-label">
            {step ? stepLabel(step, waiting) : 'Séance terminée'}
          </span>
          <span className="session-counter-value">
            {isRepsWork && step?.kind === 'work' ? (
              <>
                {reps}
                <small> / {step.target}</small>
              </>
            ) : (
              <>
                {remaining}
                <small> s</small>
              </>
            )}
          </span>
          {paused && <span className="session-paused">En pause</span>}
        </div>
      </section>

      <section className="card session-cues" aria-label="Points clés">
        {exercise.cues.map((cue) => (
          <div key={cue}>
            <CueIcon />
            {cue}
          </div>
        ))}
        <div className="session-warning">
          <WarningIcon />
          Douleur dans le bas du dos : arrête l’exercice
        </div>
      </section>

      <footer className="session-footer">
        <p className={message.done ? 'session-message done' : 'session-message'}>{message.text}</p>
        <div className="session-actions">
          <button
            type="button"
            className="session-too-hard"
            disabled={!state.pending && step?.kind !== 'work'}
            onClick={() => giveFeedback('tooHard')}
          >
            Trop dur
          </button>
          <button
            type="button"
            className="session-success"
            disabled={!state.pending}
            onClick={() => giveFeedback('success')}
          >
            Réussi
          </button>
        </div>
      </footer>
    </main>
  );
}
