import { DEFAULT_SETTINGS, type CheckItem } from '@tonus/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../data/db';
import { TodayScreen } from './TodayScreen';

// Only Date is faked: Dexie keeps its real timers and promises.
function setClock(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
}

async function seed(checks: [string, CheckItem][] = [], startDate = '2027-01-04') {
  await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate } });
  await db.checkIns.bulkAdd(
    checks.map(([date, item]) => ({ date, item, value: true, recordedAt: `${date}T12:00:00Z` })),
  );
}

const renderToday = () =>
  render(<TodayScreen now={new Date()} onStartTraining={() => undefined} />);

const row = (name: RegExp) => screen.findByRole('button', { name });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('écran Aujourd’hui', () => {
  it('cocher une case met à jour la case et l’anneau', async () => {
    setClock('2027-01-05T17:00:00Z'); // mardi 18:00 : 4 cases
    await seed();
    renderToday();
    expect(await screen.findByRole('img', { name: '0 cases cochées sur 4' })).toBeTruthy();

    fireEvent.click(await row(/Légumes au déjeuner/));
    expect(await screen.findByRole('img', { name: '1 cases cochées sur 4' })).toBeTruthy();
    expect((await row(/Légumes au déjeuner/)).getAttribute('aria-pressed')).toBe('true');
  });

  it('les pointages survivent à un redémarrage de l’app', async () => {
    setClock('2027-01-05T17:00:00Z');
    await seed();
    const first = renderToday();
    fireEvent.click(await row(/Pas de grignotage/));
    await screen.findByRole('img', { name: '1 cases cochées sur 4' });
    first.unmount();
    db.close();
    await db.open();

    renderToday();
    expect((await row(/Pas de grignotage/)).getAttribute('aria-pressed')).toBe('true');
  });

  it('le lundi, l’anneau compte aussi le gainage et la pesée (x/6)', async () => {
    setClock('2027-01-11T17:00:00Z');
    await seed();
    renderToday();
    expect(await screen.findByRole('img', { name: '0 cases cochées sur 6' })).toBeTruthy();
  });

  it('le volley ne compte pas dans l’anneau', async () => {
    setClock('2027-01-05T17:00:00Z');
    await seed([['2027-01-05', 'volley']]);
    renderToday();
    expect(await screen.findByRole('img', { name: '0 cases cochées sur 4' })).toBeTruthy();
    expect((await row(/^Volley/)).getAttribute('aria-pressed')).toBe('true');
  });

  it('le joker sucré valide « Pas de sucre » et en retire un', async () => {
    setClock('2027-01-05T17:00:00Z');
    await seed();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Joker' }));
    expect(await screen.findByRole('button', { name: 'Joker utilisé' })).toBeTruthy();
    expect((await row(/Pas de sucre/)).getAttribute('aria-pressed')).toBe('true');
    expect(await row(/Validé avec un joker sucré/)).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
  });

  it('plus de joker sucré disponible : le bouton est désactivé', async () => {
    setClock('2027-01-06T17:00:00Z');
    await seed([
      ['2027-01-04', 'sugarJoker'],
      ['2027-01-05', 'sugarJoker'],
    ]);
    renderToday();
    expect((await screen.findByRole('button', { name: 'Joker' })).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('le matin, on peut basculer sur la veille et la cocher', async () => {
    setClock('2027-01-06T09:00:00Z'); // mercredi 10:00
    await seed();
    renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Hier, jusqu’à midi' }));
    expect(await screen.findByRole('heading', { name: 'Hier' })).toBeTruthy();
    fireEvent.click(await row(/Légumes au dîner/));
    await screen.findByRole('img', { name: '1 cases cochées sur 4' });
    const rows = await db.checkIns.toArray();
    expect(rows.map((r) => [r.date, r.item, r.value])).toEqual([['2027-01-05', 'vegDinner', true]]);
  });

  it('l’après-midi, la veille n’est plus proposée', async () => {
    setClock('2027-01-06T13:00:00Z');
    await seed();
    renderToday();
    await screen.findByRole('heading', { name: 'Aujourd’hui' });
    expect(screen.queryByRole('button', { name: 'Hier, jusqu’à midi' })).toBeNull();
  });

  it('à midi, l’écran revient de la veille à aujourd’hui', async () => {
    setClock('2027-01-06T10:59:00Z'); // 11:59
    await seed();
    const view = renderToday();
    fireEvent.click(await screen.findByRole('button', { name: 'Hier, jusqu’à midi' }));
    await screen.findByRole('heading', { name: 'Hier' });

    setClock('2027-01-06T11:01:00Z'); // 12:01
    await act(async () => {
      view.rerender(<TodayScreen now={new Date()} onStartTraining={() => undefined} />);
    });
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui' })).toBeTruthy();
  });

  it('affiche la série en cours, jours du jour compris', async () => {
    setClock('2027-01-07T17:00:00Z'); // jeudi
    await seed([
      ['2027-01-04', 'noSnack'],
      ['2027-01-05', 'noSnack'],
      ['2027-01-06', 'noSnack'],
      ['2027-01-07', 'noSnack'],
    ]);
    renderToday();
    expect(await row(/Pas de grignotage imprévu Série de 4 jours/)).toBeTruthy();
  });
});
