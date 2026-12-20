import { DEFAULT_SETTINGS, indexCheckIns, type PlanStep } from '@tonus/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { saveCompletedSession } from '../data/store';
import { SessionRunner } from './SessionRunner';

const tinyPlan: PlanStep[] = [
  { kind: 'prepare', exerciseId: 'plank', round: 1, durationSec: 2 },
  {
    kind: 'work',
    exerciseId: 'plank',
    round: 1,
    side: null,
    lastOfExercise: true,
    target: 3,
    durationSec: 3,
  },
];

const counter = () => document.querySelector('.session-counter-label')?.textContent;

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('écran de séance', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-04T17:00:00Z'));
  });

  it('s’enchaîne seul, puis attend « Réussi » à la fin de l’exercice', () => {
    const onFinished = vi.fn();
    render(
      <SessionRunner
        session="A"
        plan={tinyPlan}
        targets={{ plank: 3 }}
        onFinished={onFinished}
        onQuit={() => undefined}
      />,
    );
    expect(counter()).toBe('Prépare-toi');
    expect(button('Réussi').disabled).toBe(true);

    act(() => vi.advanceTimersByTime(2200));
    expect(counter()).toBe('Maintien');
    expect(button('Réussi').disabled).toBe(true);
    expect(button('Trop dur').disabled).toBe(false);

    act(() => vi.advanceTimersByTime(3200));
    expect(screen.getByText('Comment s’est passé : Planche ?')).toBeTruthy();
    expect(button('Réussi').disabled).toBe(false);
    expect(onFinished).not.toHaveBeenCalled();

    act(() => fireEvent.click(button('Réussi')));
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished.mock.calls[0]?.[0].results).toEqual({ plank: ['success'] });
  });

  it('« Trop dur » pendant l’effort termine l’exercice', () => {
    const onFinished = vi.fn();
    render(
      <SessionRunner
        session="A"
        plan={tinyPlan}
        targets={{ plank: 3 }}
        onFinished={onFinished}
        onQuit={() => undefined}
      />,
    );
    act(() => vi.advanceTimersByTime(2200));
    act(() => fireEvent.click(button('Trop dur')));
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished.mock.calls[0]?.[0].results).toEqual({ plank: ['tooHard'] });
  });

  it('la pause gèle le minuteur', () => {
    render(
      <SessionRunner
        session="A"
        plan={tinyPlan}
        targets={{ plank: 3 }}
        onFinished={() => undefined}
        onQuit={() => undefined}
      />,
    );
    act(() => fireEvent.click(button('Mettre en pause')));
    act(() => vi.advanceTimersByTime(10_000));
    expect(counter()).toBe('Prépare-toi');
    expect(screen.getByText('En pause')).toBeTruthy();
    act(() => fireEvent.click(button('Reprendre la séance')));
    act(() => vi.advanceTimersByTime(2200));
    expect(counter()).toBe('Maintien');
  });
});

describe('fin de séance', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate: '2027-01-04' } });
  });

  it('enregistre la séance et coche le gainage du jour', async () => {
    const now = new Date('2027-01-04T18:00:00Z');
    await saveCompletedSession(
      {
        date: '2027-01-04',
        completedAt: now.toISOString(),
        session: 'A',
        exercises: [{ exerciseId: 'plank', format: 'hold', target: 30, results: ['success'] }],
      },
      now,
    );
    expect(await db.sessions.count()).toBe(1);
    const index = indexCheckIns(await db.checkIns.toArray());
    expect(index.isChecked('2027-01-04', 'core')).toBe(true);
  });
});
