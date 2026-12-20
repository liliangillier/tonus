import type { WebAuthnCredential } from '@simplewebauthn/server';
import type { Db } from '../db.js';

export interface PasskeyStore {
  list(): WebAuthnCredential[];
  get(id: string): WebAuthnCredential | undefined;
  add(credential: WebAuthnCredential, now: number): void;
  updateCounter(id: string, counter: number, now: number): void;
  count(): number;
}

interface Row {
  id: string;
  public_key: Uint8Array;
  counter: number;
  transports: string | null;
}

function toCredential(row: Row): WebAuthnCredential {
  const credential: WebAuthnCredential = {
    id: row.id,
    publicKey: new Uint8Array(row.public_key),
    counter: row.counter,
  };
  if (row.transports) credential.transports = JSON.parse(row.transports) as string[];
  return credential;
}

export function createPasskeyStore(db: Db): PasskeyStore {
  const all = db.prepare('SELECT id, public_key, counter, transports FROM passkeys');
  const one = db.prepare('SELECT id, public_key, counter, transports FROM passkeys WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO passkeys (id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const update = db.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?');
  const count = db.prepare('SELECT COUNT(*) AS n FROM passkeys');

  return {
    list: () => (all.all() as unknown as Row[]).map(toCredential),
    get(id) {
      const row = one.get(id) as Row | undefined;
      return row && toCredential(row);
    },
    add(credential, now) {
      insert.run(
        credential.id,
        credential.publicKey,
        credential.counter,
        credential.transports ? JSON.stringify(credential.transports) : null,
        now,
      );
    },
    updateCounter(id, counter, now) {
      update.run(counter, now, id);
    },
    count: () => (count.get() as { n: number }).n,
  };
}

/** One-time WebAuthn challenges, kept in memory for 5 minutes. */
export function createChallengeStore(now: () => number = Date.now, ttlMs = 5 * 60 * 1000) {
  const pending = new Map<string, number>();
  return {
    remember(challenge: string) {
      const t = now();
      for (const [key, expiresAt] of pending) if (expiresAt <= t) pending.delete(key);
      pending.set(challenge, t + ttlMs);
    },
    /** Returns true once for a known, unexpired challenge. */
    consume(challenge: string): boolean {
      const expiresAt = pending.get(challenge);
      pending.delete(challenge);
      return expiresAt !== undefined && expiresAt > now();
    },
  };
}
