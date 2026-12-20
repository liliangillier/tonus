import { addDays, todayInParis } from '@tonus/core';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

/**
 * Encrypted backups sent by the phone. The server never holds the passphrase: it stores
 * an opaque envelope, one file per day (the latest of the day wins), for RETENTION_DAYS.
 */
export const RETENTION_DAYS = 30;

const FILE = /^(\d{4}-\d{2}-\d{2})\.json$/;

export interface BackupInfo {
  date: string;
  savedAt: number;
  size: number;
}

export interface BackupStore {
  save(envelope: unknown): BackupInfo;
  list(): BackupInfo[];
  read(date: string): string | undefined;
}

export function createBackupStore(dir: string, now: () => number): BackupStore {
  mkdirSync(dir, { recursive: true });

  const info = (date: string): BackupInfo => {
    const stat = statSync(join(dir, `${date}.json`));
    return { date, savedAt: stat.mtimeMs, size: stat.size };
  };

  const dates = () =>
    readdirSync(dir)
      .map((name) => FILE.exec(name)?.[1])
      .filter((date): date is string => date !== undefined)
      .sort()
      .reverse();

  return {
    save(envelope) {
      const date = todayInParis(now());
      const path = join(dir, `${date}.json`);
      // Written next to its final place, then renamed: a crash never leaves half a file.
      const temporary = `${path}.tmp`;
      writeFileSync(temporary, JSON.stringify(envelope), { mode: 0o600 });
      renameSync(temporary, path);
      const oldest = addDays(date, -(RETENTION_DAYS - 1));
      for (const old of dates().filter((d) => d < oldest)) unlinkSync(join(dir, `${old}.json`));
      return info(date);
    },
    list: () => dates().map(info),
    read(date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
      try {
        return readFileSync(join(dir, `${date}.json`), 'utf8');
      } catch {
        return undefined;
      }
    },
  };
}
