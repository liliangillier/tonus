import {
  DEFAULT_SETTINGS,
  todayInParis,
  type CheckIn,
  type CompletedSession,
  type Pause,
  type Settings,
  type Weighing,
} from '@tonus/core';
import { Dexie, type EntityTable } from 'dexie';
import type { BackupKey } from '../backup/crypto';

/**
 * Everything of daily life lives here, on the phone. Records are stored as the rules in
 * @tonus/core expect them; streaks are never stored, always recomputed.
 *
 * Check-ins are an append-only log: each tick or untick adds a row stamped with the time
 * it was made, and the rules keep the latest one made before the catch-up deadline.
 */
export type CheckInRow = CheckIn & { id?: number; recordedAt: string };
export type WeighingRow = Weighing & { id?: number; recordedAt: string };
export type PauseRow = Pause & { id?: number };
export type SessionRow = CompletedSession & { id?: number; completedAt: string };
/** Reminder preferences, sent to the server's Web Push service (lot 6). Times are "HH:MM". */
export interface Reminders {
  evening: { enabled: boolean; time: string };
  weighIn: { enabled: boolean; time: string };
}

export const DEFAULT_REMINDERS: Reminders = {
  evening: { enabled: true, time: '21:00' },
  weighIn: { enabled: true, time: '07:30' },
};

export type MetaRow =
  | { key: 'settings'; value: Settings }
  | { key: 'reminders'; value: Reminders }
  /** Key of the automatic backups (lot 6). Never exported: it stays on this phone. */
  | { key: 'backupKey'; value: BackupKey }
  /** Last automatic backup sent to the server. */
  | { key: 'backupState'; value: { uploadedAt: string; fingerprint: string } }
  /** Starting values of the exercises, set at the first session of each type. */
  | { key: 'trainingStart'; value: Record<string, number> };

export class TonusDb extends Dexie {
  checkIns!: EntityTable<CheckInRow, 'id'>;
  weighings!: EntityTable<WeighingRow, 'id'>;
  pauses!: EntityTable<PauseRow, 'id'>;
  sessions!: EntityTable<SessionRow, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'tonus') {
    super(name);
    // Schema history: never edit a published version, add a new one with an upgrade.
    this.version(1).stores({
      checkIns: '++id, date, [date+item]',
      weighings: '++id, date',
      pauses: '++id, start',
      sessions: '++id, date',
      meta: 'key',
    });
    // First launch: tracking starts today.
    this.on('populate', (tx) => {
      void tx.table('meta').add({
        key: 'settings',
        value: { ...DEFAULT_SETTINGS, startDate: todayInParis(new Date()) },
      } satisfies MetaRow);
    });
  }
}

export const db = new TonusDb();
