import { APP_TIME_ZONE, todayInParis } from '@tonus/core';
import { useEffect, useState } from 'react';
import { ApiError } from '../api';
import {
  fetchServerBackup,
  listServerBackups,
  restoreServerBackup,
  runAutoBackup,
  setPassphrase,
  useBackupStatus,
  type ServerBackup,
} from '../backup/auto';
import { DecryptError } from '../backup/crypto';
import { BackupError } from '../data/backup';
import { Sheet } from '../ui/Sheet';

export const MIN_PASSPHRASE_LENGTH = 12;

const time = (date: Date) =>
  new Intl.DateTimeFormat('fr-FR', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: APP_TIME_ZONE,
  })
    .format(date)
    .replace(':', ' h ');

const dayMonth = (date: string) =>
  new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: APP_TIME_ZONE,
  }).format(new Date(`${date}T12:00:00Z`));

/** "aujourd’hui à 21 h 04", "hier à 8 h 10", "le 12 janvier à 21 h 04". */
export function whenText(iso: string, now: Date) {
  const at = new Date(iso);
  const day = todayInParis(at);
  const today = todayInParis(now);
  const yesterday = todayInParis(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  if (day === today) return `aujourd’hui à ${time(at)}`;
  if (day === yesterday) return `hier à ${time(at)}`;
  return `le ${dayMonth(day)} à ${time(at)}`;
}

function PassphraseSheet({
  changing,
  onDone,
  onClose,
}: {
  changing: boolean;
  onDone: (text: string) => void;
  onClose: () => void;
}) {
  const [phrase, setPhrase] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (phrase.length < MIN_PASSPHRASE_LENGTH)
      return setError(
        `Au moins ${MIN_PASSPHRASE_LENGTH} caractères : plusieurs mots, par exemple.`,
      );
    if (phrase !== again) return setError('Les deux saisies ne sont pas identiques.');
    setBusy(true);
    await setPassphrase(phrase);
    const sent = await runAutoBackup().catch(() => false);
    onDone(
      sent
        ? 'Sauvegarde automatique activée : une première copie chiffrée est sur le serveur.'
        : 'Sauvegarde automatique activée : la première copie partira dès que le serveur répondra.',
    );
  };

  return (
    <Sheet
      title={changing ? 'Changer la phrase secrète' : 'Sauvegarde automatique'}
      sub="La sauvegarde est chiffrée sur le téléphone avec cette phrase. Le serveur ne la connaît jamais : sans elle, impossible de restaurer. Garde-la dans ton gestionnaire de mots de passe."
      confirmLabel={busy ? 'Chiffrement…' : 'Activer'}
      confirmDisabled={busy}
      error={error}
      onConfirm={save}
      onClose={onClose}
    >
      <label className="field">
        Phrase secrète
        <input
          type="password"
          autoComplete="new-password"
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
        />
      </label>
      <label className="field">
        Encore une fois
        <input
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
      </label>
      {changing && (
        <p className="hint">
          Les sauvegardes déjà sur le serveur restent lisibles avec l’ancienne phrase.
        </p>
      )}
    </Sheet>
  );
}

function RestoreSheet({
  onDone,
  onClose,
}: {
  onDone: (text: string) => void;
  onClose: () => void;
}) {
  const [backups, setBackups] = useState<ServerBackup[]>();
  const [date, setDate] = useState('');
  const [phrase, setPhrase] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listServerBackups().then(
      (list) => {
        setBackups(list);
        setDate(list[0]?.date ?? '');
      },
      () => setError('Le serveur ne répond pas : réessaie avec du réseau.'),
    );
  }, []);

  const restore = async () => {
    setError(undefined);
    setBusy(true);
    try {
      const { backup, key } = await fetchServerBackup(date, phrase);
      const label = dayMonth(date);
      if (
        !window.confirm(
          `Remplacer toutes les données du téléphone par la sauvegarde du ${label} ? Les données actuelles seront effacées.`,
        )
      )
        return;
      await restoreServerBackup(backup, key);
      onDone(`Sauvegarde du ${label} restaurée.`);
    } catch (problem) {
      setError(
        problem instanceof DecryptError || problem instanceof BackupError
          ? problem.message
          : problem instanceof ApiError && problem.status < 500
            ? problem.message
            : 'Le serveur ne répond pas : réessaie avec du réseau.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title="Restaurer une sauvegarde"
      sub="Remplace toutes les données du téléphone. Les séries sont recalculées à l’identique."
      confirmLabel={busy ? 'Déchiffrement…' : 'Restaurer'}
      confirmDisabled={busy || !date || !phrase}
      error={error}
      onConfirm={restore}
      onClose={onClose}
    >
      {backups === undefined && !error && <p className="hint">Recherche des sauvegardes…</p>}
      {backups?.length === 0 && <p className="hint">Aucune sauvegarde sur le serveur.</p>}
      {backups && backups.length > 0 && (
        <label className="field">
          Sauvegarde
          <select value={date} onChange={(e) => setDate(e.target.value)}>
            {backups.map((b) => (
              <option key={b.date} value={b.date}>
                {dayMonth(b.date)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        Phrase secrète
        <input
          type="password"
          autoComplete="current-password"
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
        />
      </label>
    </Sheet>
  );
}

/** Automatic encrypted backup: turn on, change the passphrase, restore. */
export function BackupRows({
  now,
  onStatus,
}: {
  now: Date;
  onStatus: (status: { error: boolean; text: string }) => void;
}) {
  const status = useBackupStatus();
  const [sheet, setSheet] = useState<'passphrase' | 'restore' | null>(null);
  if (!status) return null;
  const done = (text: string) => {
    setSheet(null);
    onStatus({ error: false, text });
  };

  return (
    <>
      <div className="row info-row">
        <span className="row-text">
          <span className="row-label">Sauvegarde automatique</span>
          <span className="row-sub">
            {!status.enabled
              ? 'Chiffrée sur le téléphone · pas encore activée'
              : status.uploadedAt
                ? `Dernière ${whenText(status.uploadedAt, now)}`
                : 'Activée · premier envoi en attente'}
          </span>
        </span>
        <span className="data-actions">
          {!status.enabled && (
            <button
              type="button"
              className="pill pill-primary"
              onClick={() => setSheet('passphrase')}
            >
              Activer
            </button>
          )}
          <button type="button" className="pill pill-outline" onClick={() => setSheet('restore')}>
            Restaurer
          </button>
        </span>
      </div>
      {status.enabled && (
        <button type="button" className="row setting-row" onClick={() => setSheet('passphrase')}>
          <span className="row-text">
            <span className="row-label">Changer la phrase secrète</span>
          </span>
        </button>
      )}
      {sheet === 'passphrase' && (
        <PassphraseSheet changing={status.enabled} onDone={done} onClose={() => setSheet(null)} />
      )}
      {sheet === 'restore' && <RestoreSheet onDone={done} onClose={() => setSheet(null)} />}
    </>
  );
}
