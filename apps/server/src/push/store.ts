import type { Db } from '../db.js';
import { DEFAULT_REMINDERS, type ReminderKind, type ReminderPrefs } from './reminders.js';

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushStore {
  subscribe(subscription: PushSubscriptionRecord): void;
  unsubscribe(endpoint: string): void;
  subscriptions(): PushSubscriptionRecord[];
  prefs(): ReminderPrefs;
  setPrefs(prefs: ReminderPrefs): void;
  lastSent(): Partial<Record<ReminderKind, string>>;
  markSent(kind: ReminderKind, date: string): void;
}

export function createPushStore(db: Db, now: () => number): PushStore {
  const getJson = <T>(key: string, fallback: T): T => {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row ? (JSON.parse(row.value) as T) : fallback;
  };
  const setJson = (key: string, value: unknown) =>
    db
      .prepare(
        'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, JSON.stringify(value));

  return {
    subscribe({ endpoint, keys }) {
      db.prepare(
        `INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
      ).run(endpoint, keys.p256dh, keys.auth, now());
    },
    unsubscribe(endpoint) {
      db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
    },
    subscriptions() {
      const rows = db.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions').all() as {
        endpoint: string;
        p256dh: string;
        auth: string;
      }[];
      return rows.map(({ endpoint, p256dh, auth }) => ({ endpoint, keys: { p256dh, auth } }));
    },
    prefs: () => ({ ...DEFAULT_REMINDERS, ...getJson<Partial<ReminderPrefs>>('reminders', {}) }),
    setPrefs: (prefs) => setJson('reminders', prefs),
    lastSent: () => getJson('reminders.lastSent', {}),
    markSent(kind, date) {
      setJson('reminders.lastSent', { ...getJson('reminders.lastSent', {}), [kind]: date });
    },
  };
}
