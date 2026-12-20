import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

const MIGRATIONS: string[] = [
  `CREATE TABLE sessions (
     token_hash   TEXT PRIMARY KEY,
     created_at   INTEGER NOT NULL,
     expires_at   INTEGER NOT NULL,
     refreshed_at INTEGER NOT NULL,
     user_agent   TEXT
   );
   CREATE TABLE passkeys (
     id           TEXT PRIMARY KEY,
     public_key   BLOB NOT NULL,
     counter      INTEGER NOT NULL,
     transports   TEXT,
     created_at   INTEGER NOT NULL,
     last_used_at INTEGER
   );`,
  // Lot 6: Web Push subscriptions (one per device) and small settings (reminders).
  `CREATE TABLE push_subscriptions (
     endpoint   TEXT PRIMARY KEY,
     p256dh     TEXT NOT NULL,
     auth       TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE kv (
     key   TEXT PRIMARY KEY,
     value TEXT NOT NULL
   );`,
];

/** Opens (or creates) the server database and applies pending migrations. */
export function openDb(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return db;
}
