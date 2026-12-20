import {
  DEFAULT_SETTINGS,
  type CheckIn,
  type CompletedSession,
  type Instant,
  type Pause,
  type Settings,
  type Weighing,
} from '@tonus/core';
import { db, type Reminders } from './db';

/**
 * Everything on the phone, as one JSON document: the manual export of the settings, the
 * nightly backup (encrypted, lot 6) and the migration to the V2 app all use it.
 */
export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  settings: Settings;
  reminders?: Reminders;
  trainingStart?: Record<string, number>;
  checkIns: CheckIn[];
  weighings: Weighing[];
  pauses: Pause[];
  sessions: CompletedSession[];
}

export const BACKUP_FORMAT = 'tonus-backup';
export const BACKUP_VERSION = 1;

/** A file that cannot be restored; the message is shown as is. */
export class BackupError extends Error {}

const withoutId = <T extends { id?: number }>({ id: _id, ...rest }: T) => rest;

export async function exportBackup(now = new Date()): Promise<Backup> {
  return db.transaction(
    'r',
    [db.meta, db.checkIns, db.weighings, db.pauses, db.sessions],
    async () => {
      const [settings, reminders, trainingStart, checkIns, weighings, pauses, sessions] =
        await Promise.all([
          db.meta.get('settings'),
          db.meta.get('reminders'),
          db.meta.get('trainingStart'),
          db.checkIns.toArray(),
          db.weighings.toArray(),
          db.pauses.toArray(),
          db.sessions.toArray(),
        ]);
      if (settings?.key !== 'settings') throw new BackupError('Aucun réglage à exporter.');
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: now.toISOString(),
        settings: settings.value,
        ...(reminders?.key === 'reminders' && { reminders: reminders.value }),
        ...(trainingStart?.key === 'trainingStart' && { trainingStart: trainingStart.value }),
        checkIns: checkIns.map(withoutId),
        weighings: weighings.map(withoutId),
        pauses: pauses.map(withoutId),
        sessions: sessions.map(withoutId),
      };
    },
  );
}

// --- Validation: a backup is only restored if every record is one the rules understand.

type Check = (value: unknown) => boolean;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isDate: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isInstant: Check = (v) =>
  (typeof v === 'string' && !Number.isNaN(Date.parse(v))) ||
  (typeof v === 'number' && Number.isFinite(v));
const isNumber: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const isCount: Check = (v) => Number.isInteger(v) && (v as number) >= 0;
const isWeekday: Check = (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 7;
const isTime: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const oneOf =
  (...values: unknown[]): Check =>
  (v) =>
    values.includes(v);
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v);
const arrayOf =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check);
const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]));

const CHECK_ITEMS = [
  'vegLunch',
  'vegDinner',
  'noSnack',
  'noSugar',
  'sugarJoker',
  'core',
  'volley',
  'vegChallenge',
];

const thresholds = {
  vegMealsPerDay: oneOf(1, 2),
  coreSessionsPerWeek: isCount,
  sugarJokersPerWeek: isCount,
};

const isSettings = shape({
  startDate: isDate,
  pauseDaysPerYear: isCount,
  ...thresholds,
  coreDays: arrayOf(isWeekday),
  weighInDay: isWeekday,
  thresholdChanges: optional(arrayOf(shape({ from: isDate, ...thresholds }))),
  inactiveHabits: optional(arrayOf((v) => typeof v === 'string')),
});

const isReminder = shape({ enabled: (v) => typeof v === 'boolean', time: isTime });

const RECORDS: Record<string, Check> = {
  checkIns: arrayOf(
    shape({
      date: isDate,
      item: oneOf(...CHECK_ITEMS),
      value: (v) => typeof v === 'boolean',
      recordedAt: isInstant,
    }),
  ),
  weighings: arrayOf(
    shape({
      date: isDate,
      weightKg: optional(isNumber),
      waistCm: optional(isNumber),
      fatPct: optional(isNumber),
      source: oneOf('manual', 'healthConnect'),
      recordedAt: isInstant,
    }),
  ),
  pauses: arrayOf(shape({ start: isDate, end: isDate })),
  sessions: arrayOf(
    shape({
      date: isDate,
      completedAt: isInstant,
      session: oneOf('A', 'B', 'C'),
      exercises: arrayOf(
        shape({
          exerciseId: (v) => typeof v === 'string',
          format: oneOf('hold', 'reps'),
          target: isNumber,
          results: arrayOf(oneOf('success', 'tooHard')),
        }),
      ),
    }),
  ),
};

const LABELS: Record<string, string> = {
  checkIns: 'les pointages',
  weighings: 'les pesées',
  pauses: 'les pauses',
  sessions: 'les séances',
};

/** Reads an exported file. Throws a BackupError, in French, when it cannot be restored. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('Ce fichier n’est pas une sauvegarde Tonus.');
  }
  if (!isObject(data) || data.format !== BACKUP_FORMAT)
    throw new BackupError('Ce fichier n’est pas une sauvegarde Tonus.');
  if (data.version !== BACKUP_VERSION)
    throw new BackupError('Cette sauvegarde vient d’une autre version de l’app.');
  if (!isInstant(data.exportedAt)) throw new BackupError('La date de la sauvegarde est illisible.');
  // Settings written before a field existed are completed with its default.
  const settings = isObject(data.settings) ? { ...DEFAULT_SETTINGS, ...data.settings } : null;
  if (!isSettings(settings))
    throw new BackupError('Les réglages de la sauvegarde sont illisibles.');
  if (
    data.reminders !== undefined &&
    !shape({ evening: isReminder, weighIn: isReminder })(data.reminders)
  )
    throw new BackupError('Les rappels de la sauvegarde sont illisibles.');
  if (
    data.trainingStart !== undefined &&
    !(isObject(data.trainingStart) && Object.values(data.trainingStart).every(isNumber))
  )
    throw new BackupError('Les valeurs de départ des séances sont illisibles.');
  for (const [key, check] of Object.entries(RECORDS)) {
    if (!check(data[key]))
      throw new BackupError(`La sauvegarde est abîmée : ${LABELS[key] ?? key} sont illisibles.`);
  }
  return { ...(data as unknown as Backup), settings: settings as Settings };
}

const toIso = (instant: Instant) => new Date(instant).toISOString();

/** Replaces everything on the phone with the backup, in one transaction. */
export async function restoreBackup(backup: Backup) {
  await db.transaction(
    'rw',
    [db.meta, db.checkIns, db.weighings, db.pauses, db.sessions],
    async () => {
      await Promise.all([
        // Only what a backup holds: the backup key and its state belong to this phone.
        db.meta.bulkDelete(['settings', 'reminders', 'trainingStart']),
        db.checkIns.clear(),
        db.weighings.clear(),
        db.pauses.clear(),
        db.sessions.clear(),
      ]);
      await db.meta.put({ key: 'settings', value: backup.settings });
      if (backup.reminders) await db.meta.put({ key: 'reminders', value: backup.reminders });
      if (backup.trainingStart)
        await db.meta.put({ key: 'trainingStart', value: backup.trainingStart });
      await db.checkIns.bulkAdd(
        backup.checkIns.map((c) => ({ ...c, recordedAt: toIso(c.recordedAt) })),
      );
      await db.weighings.bulkAdd(
        backup.weighings.map((w) => ({ ...w, recordedAt: toIso(w.recordedAt) })),
      );
      await db.pauses.bulkAdd(backup.pauses);
      await db.sessions.bulkAdd(
        backup.sessions.map((s) => ({ ...s, completedAt: toIso(s.completedAt) })),
      );
    },
  );
}

/** Offers the backup as a file download: tonus-YYYY-MM-DD.json. */
export function downloadBackup(backup: Backup, date: string) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tonus-${date}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
