import type { FastifyPluginAsync } from 'fastify';
import type { VapidConfig } from '../config.js';
import type { ReminderPrefs } from '../push/reminders.js';
import { sendToAll } from '../push/scheduler.js';
import type { PushSender } from '../push/sender.js';
import type { PushStore, PushSubscriptionRecord } from '../push/store.js';

const reminderSchema = {
  type: 'object',
  required: ['enabled', 'time'],
  additionalProperties: false,
  properties: {
    enabled: { type: 'boolean' },
    time: { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' },
  },
} as const;

const KEY = { type: 'string', pattern: '^[A-Za-z0-9_=-]+$', maxLength: 256 } as const;

export interface PushDeps {
  store: PushStore;
  vapid: VapidConfig | undefined;
  send: PushSender | undefined;
}

export function pushRoutes({ store, vapid, send }: PushDeps): FastifyPluginAsync {
  return async (app) => {
    app.get('/api/push/key', async (_request, reply) => {
      if (!vapid)
        return reply.code(503).send({ error: 'Notifications non configurées sur le serveur' });
      return { publicKey: vapid.publicKey };
    });

    app.post<{ Body: PushSubscriptionRecord }>(
      '/api/push/subscribe',
      {
        schema: {
          body: {
            type: 'object',
            required: ['endpoint', 'keys'],
            properties: {
              // Push services are always https; anything else could make the server call
              // an arbitrary address.
              endpoint: { type: 'string', pattern: '^https://', maxLength: 2048 },
              keys: {
                type: 'object',
                required: ['p256dh', 'auth'],
                properties: { p256dh: KEY, auth: KEY },
              },
            },
          },
        },
      },
      async (request) => {
        const { endpoint, keys } = request.body;
        store.subscribe({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
        return { subscribed: true };
      },
    );

    app.post<{ Body: { endpoint: string } }>(
      '/api/push/unsubscribe',
      {
        schema: {
          body: {
            type: 'object',
            required: ['endpoint'],
            properties: { endpoint: { type: 'string', maxLength: 2048 } },
          },
        },
      },
      async (request) => {
        store.unsubscribe(request.body.endpoint);
        return { subscribed: false };
      },
    );

    app.post(
      '/api/push/test',
      { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
      async (_request, reply) => {
        if (!send)
          return reply.code(503).send({ error: 'Notifications non configurées sur le serveur' });
        const results = await sendToAll(store, send, 'test');
        return { sent: results.filter((r) => r === 'sent').length };
      },
    );

    app.get('/api/reminders', async () => store.prefs());

    app.post<{ Body: ReminderPrefs }>(
      '/api/reminders',
      {
        schema: {
          body: {
            type: 'object',
            required: ['evening', 'weighIn', 'weighInDay'],
            additionalProperties: false,
            properties: {
              evening: reminderSchema,
              weighIn: reminderSchema,
              weighInDay: { type: 'integer', minimum: 1, maximum: 7 },
            },
          },
        },
      },
      async (request) => {
        store.setPrefs(request.body);
        return store.prefs();
      },
    );
  };
}
