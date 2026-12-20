import { sendNotification, WebPushError } from 'web-push';
import type { VapidConfig } from '../config.js';
import type { PushSubscriptionRecord } from './store.js';

export interface PushPayload {
  title: string;
  body: string;
  /** Replaces an earlier notification with the same tag instead of piling up. */
  tag: string;
}

/** 'gone': the device unsubscribed or the app was uninstalled; forget the subscription. */
export type SendResult = 'sent' | 'gone' | 'failed';

export type PushSender = (
  subscription: PushSubscriptionRecord,
  payload: PushPayload,
) => Promise<SendResult>;

export function createWebPushSender(vapid: VapidConfig): PushSender {
  return async (subscription, payload) => {
    try {
      await sendNotification(subscription, JSON.stringify(payload), {
        vapidDetails: vapid,
        // A reminder that cannot be delivered within a few hours is no longer useful.
        TTL: 4 * 60 * 60,
        urgency: 'normal',
      });
      return 'sent';
    } catch (error) {
      if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
        return 'gone';
      }
      return 'failed';
    }
  };
}
