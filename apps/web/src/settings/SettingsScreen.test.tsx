import { DEFAULT_SETTINGS, type Settings } from '@tonus/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportBackup, parseBackup, restoreBackup } from '../data/backup';
import { db } from '../data/db';
import { endPause, startPause } from '../data/store';
import { formatTime, SettingsScreen } from './SettingsScreen';

const START = '2027-01-04';

async function settings(): Promise<Settings> {
  const row = await db.meta.get('settings');
  if (row?.key !== 'settings') throw new Error('no settings');
  return row.value;
}

function renderAt(iso: string) {
  const now = new Date(iso);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  return render(<SettingsScreen now={now} onBack={() => undefined} />);
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, startDate: START } });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('seuils', () => {
  it('avant le premier bilan, un nouveau seuil s’applique tout de suite', async () => {
    renderAt('2027-01-04T17:00:00Z');
    fireEvent.click(await screen.findByRole('button', { name: /Gainage/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Plus : Séances par semaine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () => expect((await settings()).coreSessionsPerWeek).toBe(4));
    expect((await settings()).thresholdChanges).toEqual([]);
    expect(await screen.findByText('4 séances par semaine')).toBeTruthy();
  });

  it('ensuite, il attend le lundi suivant et la ligne le dit', async () => {
    renderAt('2027-01-13T17:00:00Z'); // mercredi
    fireEvent.click(await screen.findByRole('button', { name: /Jokers sucrés/ }));
    expect(screen.getByText(/S’applique à partir du lundi 18 janvier/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Moins : Jokers par semaine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () =>
      expect((await settings()).thresholdChanges).toEqual([
        { from: '2027-01-18', vegMealsPerDay: 2, coreSessionsPerWeek: 3, sugarJokersPerWeek: 1 },
      ]),
    );
    expect((await settings()).sugarJokersPerWeek).toBe(2);
    expect(await screen.findByText('1 par semaine')).toBeTruthy();
    expect(screen.getByText('À partir du 18 janvier')).toBeTruthy();
  });

  it('légumes : un repas sur deux', async () => {
    renderAt('2027-01-04T17:00:00Z');
    fireEvent.click(await screen.findByRole('button', { name: /Légumes/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Un repas sur deux' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () => expect((await settings()).vegMealsPerDay).toBe(1));
  });

  it('jours de gainage et jour de pesée', async () => {
    renderAt('2027-01-13T17:00:00Z');
    fireEvent.click(await screen.findByRole('button', { name: /Gainage/ }));
    fireEvent.click(screen.getByRole('button', { name: 'mercredi' }));
    fireEvent.click(screen.getByRole('button', { name: 'samedi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () => expect((await settings()).coreDays).toEqual([1, 5, 6]));

    fireEvent.click(await screen.findByRole('button', { name: /Pesée Le lundi/ }));
    fireEvent.click(screen.getByRole('button', { name: 'dimanche' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () => expect((await settings()).weighInDay).toBe(7));
    expect(await screen.findByText('Le dimanche à 7 h 30')).toBeTruthy();
  });
});

describe('rappels', () => {
  it('interrupteurs et heure', async () => {
    renderAt('2027-01-13T17:00:00Z');
    const evening = await screen.findByRole('switch', { name: 'Rappel du soir' });
    expect(evening.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(evening);
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Rappel du soir' }).getAttribute('aria-checked'),
      ).toBe('false'),
    );

    fireEvent.click(screen.getByRole('button', { name: /Tous les jours à 21 h/ }));
    fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '20:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Tous les jours à 20 h 30')).toBeTruthy();
    // Choosing a time turns the reminder back on.
    expect(
      screen.getByRole('switch', { name: 'Rappel du soir' }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('format des heures', () => {
    expect(formatTime('21:00')).toBe('21 h');
    expect(formatTime('07:30')).toBe('7 h 30');
  });
});

describe('pause', () => {
  it('activer pour 3 jours puis reprendre', async () => {
    renderAt('2027-01-13T17:00:00Z');
    fireEvent.click(await screen.findByRole('button', { name: 'Activer' }));
    for (let i = 0; i < 4; i++)
      fireEvent.click(screen.getByRole('button', { name: 'Moins : Durée' }));
    expect(screen.getByText(/Du mercredi 13 janvier au vendredi 15 janvier inclus/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Activer' }));

    expect(await screen.findByText('Pause en cours')).toBeTruthy();
    expect(
      screen.getByText(/Séries gelées jusqu’au 15 janvier · 11 jours restants en 2027/),
    ).toBeTruthy();
    expect(await db.pauses.toArray()).toMatchObject([{ start: '2027-01-13', end: '2027-01-15' }]);

    fireEvent.click(screen.getByRole('button', { name: 'Reprendre' }));
    expect(await screen.findByText('Mettre l’app en pause')).toBeTruthy();
    expect(await db.pauses.count()).toBe(0);
    expect(screen.getByText(/14 jours restants/)).toBeTruthy();
  });

  it('reprendre garde les jours déjà en pause', async () => {
    const now = new Date('2027-01-13T17:00:00Z');
    expect(await startPause(5, now)).toBeNull();
    await endPause(new Date('2027-01-15T09:00:00Z'));
    expect(await db.pauses.toArray()).toMatchObject([{ start: '2027-01-13', end: '2027-01-14' }]);
  });

  it('refuse une pause qui dépasse les jours restants ou en chevauche une autre', async () => {
    const now = new Date('2027-01-13T17:00:00Z');
    await db.pauses.add({ start: '2027-01-20', end: '2027-01-21' });
    expect(await startPause(10, now)).toBe('overlaps');
    await db.meta.put({
      key: 'settings',
      value: { ...DEFAULT_SETTINGS, startDate: START, pauseDaysPerYear: 3 },
    });
    expect(await startPause(2, now)).toBe('exceedsAllowance');
  });

  it('les jours par an ne descendent pas sous ceux déjà pris', async () => {
    await db.pauses.add({ start: '2027-01-11', end: '2027-01-15' });
    renderAt('2027-01-20T17:00:00Z');
    fireEvent.click(await screen.findByRole('button', { name: /Jours de pause par an/ }));
    for (let i = 0; i < 20; i++) {
      const less = screen.getByRole('button', {
        name: 'Moins : Jours par an',
      }) as HTMLButtonElement;
      if (less.disabled) break;
      fireEvent.click(less);
    }
    expect(screen.getByText('5 jours')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(async () => expect((await settings()).pauseDaysPerYear).toBe(5));
  });
});

describe('export et import', () => {
  const seed = async () => {
    await db.checkIns.add({
      date: '2027-01-12',
      item: 'vegLunch',
      value: true,
      recordedAt: '2027-01-12T11:00:00.000Z',
    });
    await db.weighings.add({
      date: '2027-01-11',
      weightKg: 78.4,
      waistCm: 88,
      source: 'manual',
      recordedAt: '2027-01-11T06:30:00.000Z',
    });
    await db.pauses.add({ start: '2027-02-01', end: '2027-02-03' });
    await db.sessions.add({
      date: '2027-01-11',
      completedAt: '2027-01-11T18:00:00.000Z',
      session: 'A',
      exercises: [
        { exerciseId: 'plank', format: 'hold', target: 30, results: ['success', 'tooHard'] },
      ],
    });
    await db.meta.put({ key: 'trainingStart', value: { plank: 30 } });
    await db.meta.put({
      key: 'reminders',
      value: {
        evening: { enabled: false, time: '20:00' },
        weighIn: { enabled: true, time: '07:30' },
      },
    });
  };

  it('un export relu puis restauré redonne exactement les mêmes données', async () => {
    await seed();
    const backup = await exportBackup(new Date('2027-01-13T17:00:00Z'));
    const text = JSON.stringify(backup);
    await db.delete();
    await db.open();
    await restoreBackup(parseBackup(text));
    expect(await exportBackup(new Date('2027-01-13T17:00:00Z'))).toEqual(backup);
  });

  it('les identifiants internes ne sont pas exportés', async () => {
    await seed();
    const backup = await exportBackup();
    expect(backup.checkIns[0]).not.toHaveProperty('id');
    expect(backup.format).toBe('tonus-backup');
  });

  it('refuse un fichier qui n’est pas une sauvegarde, ou abîmé', async () => {
    await seed();
    const good = await exportBackup();
    expect(() => parseBackup('pas du json')).toThrow('Ce fichier n’est pas une sauvegarde Tonus.');
    expect(() => parseBackup('{"format":"autre"}')).toThrow('pas une sauvegarde Tonus');
    expect(() => parseBackup(JSON.stringify({ ...good, version: 2 }))).toThrow('autre version');
    const badItem = { ...good, checkIns: [{ ...good.checkIns[0], item: 'pizza' }] };
    expect(() => parseBackup(JSON.stringify(badItem))).toThrow('les pointages sont illisibles');
    const badDate = { ...good, pauses: [{ start: '1er février', end: '2027-02-03' }] };
    expect(() => parseBackup(JSON.stringify(badDate))).toThrow('les pauses sont illisibles');
  });

  it('complète les réglages d’une sauvegarde plus ancienne', async () => {
    const backup = await exportBackup();
    const oldSettings: Partial<Settings> = { ...backup.settings };
    delete oldSettings.vegMealsPerDay;
    const parsed = parseBackup(JSON.stringify({ ...backup, settings: oldSettings }));
    expect(parsed.settings.vegMealsPerDay).toBe(2);
  });

  it('depuis l’écran : importer demande confirmation puis remplace tout', async () => {
    await seed();
    const backup = await exportBackup();
    await db.checkIns.clear();
    renderAt('2027-01-13T17:00:00Z');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const file = new File([JSON.stringify(backup)], 'tonus.json', { type: 'application/json' });
    fireEvent.change(await screen.findByTestId('import-file'), { target: { files: [file] } });
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(confirm).toHaveBeenCalledOnce();
    expect(await db.checkIns.count()).toBe(1);
  });

  it('depuis l’écran : un mauvais fichier ne touche à rien', async () => {
    await seed();
    renderAt('2027-01-13T17:00:00Z');
    const confirm = vi.spyOn(window, 'confirm');
    const file = new File(['{}'], 'autre.json', { type: 'application/json' });
    fireEvent.change(await screen.findByTestId('import-file'), { target: { files: [file] } });
    expect((await screen.findByRole('alert')).textContent).toContain('pas une sauvegarde Tonus');
    expect(confirm).not.toHaveBeenCalled();
    expect(await db.checkIns.count()).toBe(1);
  });
});
