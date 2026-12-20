import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { api, post } from '../api';
import { db, DEFAULT_REMINDERS } from '../data/db';

/**
 * Reminders: the server sends them at the chosen time (Web Push), even with the app closed.
 * This side asks permission, subscribes the phone, and tells the server the preferences.
 */
export type PushState = 'unsupported' | 'denied' | 'off' | 'on';

export const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

async function registration() {
  return navigator.serviceWorker.ready;
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const subscription = await (await registration()).pushManager.getSubscription();
  return subscription ? 'on' : 'off';
}

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Asks permission (must follow a tap), subscribes and registers the phone on the server. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const { publicKey } = await api<{ publicKey: string }>('/push/key');
  const manager = (await registration()).pushManager;
  const subscription =
    (await manager.getSubscription()) ??
    (await manager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromBase64Url(publicKey) as BufferSource,
    }));
  await post('/push/subscribe', subscription.toJSON());
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const subscription = await (await registration()).pushManager.getSubscription();
  if (subscription) {
    await post('/push/unsubscribe', { endpoint: subscription.endpoint }).catch(() => undefined);
    await subscription.unsubscribe();
  }
  return 'off';
}

export const sendTestNotification = () => post<{ sent: number }>('/push/test');

/**
 * Keeps the server's copy of the reminder preferences in step with the phone: sent at
 * start-up and after each change. A failure (offline) is retried at the next start.
 */
export function useReminderSync(enabled: boolean) {
  const prefs = useLiveQuery(async () => {
    const [reminders, settings] = await Promise.all([
      db.meta.get('reminders'),
      db.meta.get('settings'),
    ]);
    const value = reminders?.key === 'reminders' ? reminders.value : DEFAULT_REMINDERS;
    const weighInDay = settings?.key === 'settings' ? settings.value.weighInDay : 1;
    return JSON.stringify({ ...value, weighInDay });
  });
  useEffect(() => {
    if (!enabled || prefs === undefined) return;
    void post('/reminders', JSON.parse(prefs)).catch(() => undefined);
  }, [enabled, prefs]);
}
