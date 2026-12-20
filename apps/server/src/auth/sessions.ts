import { createHash, randomBytes } from 'node:crypto';
import type { Db } from '../db.js';

/** Sessions last a year and slide: each use pushes the expiry back. */
export const SESSION_DURATION_MS = 365 * 24 * 60 * 60 * 1000;
/** The expiry is pushed back at most once a day, to avoid a write per request. */
const REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

// Only a hash of the token is stored: a leaked database does not give a valid cookie.
const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');

export interface SessionStore {
  create(userAgent: string | undefined): string;
  /** Returns true when the token is valid, and extends it if needed. */
  touch(token: string): { valid: boolean; refreshed: boolean };
  revoke(token: string): void;
}

export function createSessionStore(db: Db, now: () => number = Date.now): SessionStore {
  const insert = db.prepare(
    'INSERT INTO sessions (token_hash, created_at, expires_at, refreshed_at, user_agent) VALUES (?, ?, ?, ?, ?)',
  );
  const select = db.prepare('SELECT expires_at, refreshed_at FROM sessions WHERE token_hash = ?');
  const refresh = db.prepare(
    'UPDATE sessions SET expires_at = ?, refreshed_at = ? WHERE token_hash = ?',
  );
  const remove = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const purge = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  return {
    create(userAgent) {
      const token = randomBytes(32).toString('base64url');
      const t = now();
      purge.run(t);
      insert.run(hashToken(token), t, t + SESSION_DURATION_MS, t, userAgent?.slice(0, 200) ?? null);
      return token;
    },
    touch(token) {
      const hash = hashToken(token);
      const row = select.get(hash) as { expires_at: number; refreshed_at: number } | undefined;
      const t = now();
      if (!row) return { valid: false, refreshed: false };
      if (row.expires_at <= t) {
        remove.run(hash);
        return { valid: false, refreshed: false };
      }
      if (t - row.refreshed_at < REFRESH_INTERVAL_MS) return { valid: true, refreshed: false };
      refresh.run(t + SESSION_DURATION_MS, t, hash);
      return { valid: true, refreshed: true };
    },
    revoke(token) {
      remove.run(hashToken(token));
    },
  };
}
