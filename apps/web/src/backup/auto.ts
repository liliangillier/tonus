import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { api, post } from '../api';
import { exportBackup, parseBackup, restoreBackup, type Backup } from '../data/backup';
import { db } from '../data/db';
import {
  createBackupKey,
  decryptBackup,
  encryptBackup,
  fingerprint,
  type BackupKey,
  type EncryptedBackup,
} from './crypto';

/** Even unchanged data is sent again after a day, so the server keeps a recent copy. */
const RESEND_AFTER_MS = 20 * 60 * 60 * 1000;
/** While the app is open, data changes are sent within this delay. */
const CHECK_EVERY_MS = 2 * 60 * 1000;

export interface ServerBackup {
  date: string;
  savedAt: number;
  size: number;
}

export async function getBackupKey(): Promise<BackupKey | undefined> {
  const row = await db.meta.get('backupKey');
  return row?.key === 'backupKey' ? row.value : undefined;
}

/** Turns on the automatic backups with a new passphrase (or changes it). */
export async function setPassphrase(passphrase: string, iterations?: number) {
  const key = await createBackupKey(passphrase, iterations);
  await db.meta.put({ key: 'backupKey', value: key });
  await db.meta.delete('backupState');
}

/**
 * Sends an encrypted backup if the data changed since the last one, or if the last one is
 * old. Does nothing without a passphrase. Returns whether a backup was sent.
 */
export async function runAutoBackup(now = new Date()): Promise<boolean> {
  const key = await getBackupKey();
  if (!key) return false;
  const backup = await exportBackup(now);
  const print = await fingerprint(backup);
  const state = await db.meta.get('backupState');
  if (
    state?.key === 'backupState' &&
    state.value.fingerprint === print &&
    now.getTime() - Date.parse(state.value.uploadedAt) < RESEND_AFTER_MS
  ) {
    return false;
  }
  await post('/backups', await encryptBackup(backup, key));
  await db.meta.put({
    key: 'backupState',
    value: { uploadedAt: now.toISOString(), fingerprint: print },
  });
  return true;
}

export function useBackupStatus() {
  return useLiveQuery(async () => {
    const [key, state] = await Promise.all([getBackupKey(), db.meta.get('backupState')]);
    return {
      enabled: key !== undefined,
      uploadedAt: state?.key === 'backupState' ? state.value.uploadedAt : undefined,
    };
  });
}

/** Backs up when the app opens, comes back to the foreground, and every 2 minutes while open. */
export function useAutoBackup(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let running = false;
    const run = () => {
      if (running || document.visibilityState !== 'visible' || !navigator.onLine) return;
      running = true;
      // Offline, server down, session expired: the next attempt will do.
      void runAutoBackup()
        .catch(() => undefined)
        .finally(() => {
          running = false;
        });
    };
    run();
    const timer = setInterval(run, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [enabled]);
}

export async function listServerBackups(): Promise<ServerBackup[]> {
  return (await api<{ backups: ServerBackup[] }>('/backups')).backups;
}

/**
 * Fetches and decrypts a server backup. Throws DecryptError on a wrong passphrase,
 * BackupError if the content cannot be restored. Nothing is changed on the phone yet.
 */
export async function fetchServerBackup(date: string, passphrase: string) {
  const envelope = await api<EncryptedBackup>(`/backups/${date}`);
  const { text, key } = await decryptBackup(envelope, passphrase);
  return { backup: parseBackup(text), key };
}

/** Restores a decrypted backup and keeps its key: the automatic backups go on. */
export async function restoreServerBackup(backup: Backup, key: BackupKey) {
  await restoreBackup(backup);
  await db.meta.put({ key: 'backupKey', value: key });
  await db.meta.put({
    key: 'backupState',
    value: { uploadedAt: new Date().toISOString(), fingerprint: await fingerprint(backup) },
  });
}
