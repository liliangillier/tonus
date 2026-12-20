import { parisDateTime } from '@tonus/core';
import { dueReminders, MESSAGES, type ReminderKind } from './reminders.js';
import type { PushSender, SendResult } from './sender.js';
import type { PushStore } from './store.js';

/** Sends a notification to every subscribed device; forgets the ones that are gone. */
export async function sendToAll(
  store: PushStore,
  send: PushSender,
  kind: ReminderKind | 'test',
): Promise<SendResult[]> {
  const message =
    kind === 'test' ? { title: 'Tonus', body: 'Les notifications fonctionnent.' } : MESSAGES[kind];
  return Promise.all(
    store.subscriptions().map(async (subscription) => {
      const result = await send(subscription, { ...message, tag: kind });
      if (result === 'gone') store.unsubscribe(subscription.endpoint);
      return result;
    }),
  );
}

/** One pass: sends the reminders that are due and records them as sent for the day. */
export async function runReminders(store: PushStore, send: PushSender, now: number) {
  const due = dueReminders(store.prefs(), store.lastSent(), now);
  const today = parisDateTime(now).date;
  for (const kind of due) {
    // Marked first: a slow or failing push service never causes a double reminder.
    store.markSent(kind, today);
    await sendToAll(store, send, kind);
  }
  return due;
}

/** Checks every 30 seconds. Returns a function that stops it. */
export function startReminderScheduler(
  store: PushStore,
  send: PushSender,
  now: () => number,
  onError: (error: unknown) => void,
  intervalMs = 30_000,
) {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    runReminders(store, send, now())
      .catch(onError)
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
