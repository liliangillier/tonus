import { DEFAULT_SETTINGS } from '@tonus/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { TodayScreen } from '../today/TodayScreen';
import { parseDecimal } from '../ui/numbers';
import { ProgressScreen } from './ProgressScreen';

function setClock(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
}

const weighing = (date: string, weightKg: number, waistCm: number) => ({
  date,
  weightKg,
  waistCm,
  source: 'manual' as const,
  recordedAt: `${date}T07:00:00Z`,
});

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate: '2027-01-04' } });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('nombres saisis', () => {
  it('accepte la virgule et le point, refuse le reste', () => {
    expect(parseDecimal('78,4')).toBe(78.4);
    expect(parseDecimal(' 78.4 ')).toBe(78.4);
    expect(parseDecimal('88')).toBe(88);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('7a')).toBeNull();
    expect(parseDecimal('-3')).toBeNull();
  });
});

describe('écran Progrès', () => {
  it('affiche la dernière valeur et la tendance, bascule sur le tour de taille', async () => {
    setClock('2027-01-27T17:00:00Z');
    await db.weighings.bulkAdd([
      weighing('2027-01-04', 80, 90),
      weighing('2027-01-11', 79.6, 89.5),
      weighing('2027-01-18', 79.4, 89.4),
      weighing('2027-01-25', 78.9, 89),
    ]);
    render(<ProgressScreen now={new Date()} />);
    expect(await screen.findByText('−1 kg en 3 semaines')).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Poids depuis le 4 janvier, tendance à la baisse/ }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tour de taille' }));
    expect(await screen.findByText(/cm en 3 semaines/)).toBeTruthy();
  });

  it('sans pesée : un message et le bouton de saisie', async () => {
    setClock('2027-01-05T17:00:00Z');
    render(<ProgressScreen now={new Date()} />);
    expect(await screen.findByText(/Pas encore de pesée/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saisir une pesée' })).toBeTruthy();
  });

  it('séries avec record et réserve de jokers', async () => {
    setClock('2027-01-11T17:00:00Z');
    for (let d = 4; d <= 10; d++) {
      const date = `2027-01-${String(d).padStart(2, '0')}`;
      await db.checkIns.bulkAdd(
        (['vegLunch', 'vegDinner'] as const).map((item) => ({
          date,
          item,
          value: true,
          recordedAt: `${date}T12:00:00Z`,
        })),
      );
    }
    render(<ProgressScreen now={new Date()} />);
    expect(await screen.findByText('1 joker')).toBeTruthy();
    // Légumes : 7 jours validés et arrêtés le 11 à midi, joker gagné.
    const veg = screen.getByText('Légumes').closest('.row') as HTMLElement;
    expect(veg.textContent).toContain('7 j');
  });

  it('progression en planche', async () => {
    setClock('2027-01-12T17:00:00Z');
    await db.sessions.bulkAdd([
      {
        date: '2027-01-04',
        completedAt: '2027-01-04T18:00:00Z',
        session: 'A',
        exercises: [{ exerciseId: 'plank', format: 'hold', target: 30, results: ['success'] }],
      },
      {
        date: '2027-01-11',
        completedAt: '2027-01-11T18:00:00Z',
        session: 'A',
        exercises: [{ exerciseId: 'plank', format: 'hold', target: 35, results: ['success'] }],
      },
    ]);
    render(<ProgressScreen now={new Date()} />);
    expect(await screen.findByText('Planche : 35 s')).toBeTruthy();
    expect(screen.getByText(/\+5 s depuis la première séance · 2 séances faites/)).toBeTruthy();
  });
});

describe('saisie de la pesée', () => {
  it('depuis Aujourd’hui : enregistre, valide la case du lundi et la pesée de la semaine', async () => {
    setClock('2027-01-11T07:00:00Z'); // lundi 08:00
    render(<TodayScreen now={new Date()} onStartTraining={() => undefined} />);
    expect(await screen.findByRole('img', { name: '0 cases cochées sur 6' })).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: /Pesée et tour de taille/ }));
    fireEvent.change(screen.getByLabelText(/^Poids/), { target: { value: '78,4' } });
    fireEvent.change(screen.getByLabelText(/^Tour de taille/), { target: { value: '88' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('img', { name: '1 cases cochées sur 6' })).toBeTruthy();
    expect(await screen.findByText(/Faite cette semaine · 78,4 kg · 88 cm/)).toBeTruthy();
    const rows = await db.weighings.toArray();
    expect(rows).toMatchObject([
      { date: '2027-01-11', weightKg: 78.4, waistCm: 88, source: 'manual' },
    ]);
  });

  it('refuse une valeur aberrante ou manquante', async () => {
    setClock('2027-01-11T07:00:00Z');
    render(<TodayScreen now={new Date()} onStartTraining={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /Pesée et tour de taille/ }));
    fireEvent.change(screen.getByLabelText(/^Poids/), { target: { value: '784' } });
    fireEvent.change(screen.getByLabelText(/^Tour de taille/), { target: { value: '88' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Le poids semble faux');

    fireEvent.change(screen.getByLabelText(/^Poids/), { target: { value: '78' } });
    fireEvent.change(screen.getByLabelText(/^Tour de taille/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Le tour de taille est à saisir',
    );
    expect(await db.weighings.count()).toBe(0);
  });

  it('une deuxième saisie le même jour remplace la première', async () => {
    setClock('2027-01-11T07:00:00Z');
    await db.weighings.add(weighing('2027-01-11', 79, 89));
    render(<TodayScreen now={new Date()} onStartTraining={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /Pesée et tour de taille/ }));
    expect((screen.getByLabelText(/^Poids/) as HTMLInputElement).value).toBe('79');
    fireEvent.change(screen.getByLabelText(/^Poids/), { target: { value: '78,6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText(/78,6 kg/);
    expect(await db.weighings.count()).toBe(1);
  });
});
