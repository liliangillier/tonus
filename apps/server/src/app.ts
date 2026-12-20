import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { createPasskeyStore } from './auth/passkeys.js';
import { createSessionStore } from './auth/sessions.js';
import { createBackupStore } from './backups.js';
import type { Config } from './config.js';
import type { Db } from './db.js';
import { authRoutes, readSessionToken, setSessionCookie } from './routes/auth.js';
import { startReminderScheduler } from './push/scheduler.js';
import { createWebPushSender, type PushSender } from './push/sender.js';
import { createPushStore } from './push/store.js';
import { backupRoutes } from './routes/backups.js';
import { healthRoutes } from './routes/health.js';
import { pushRoutes } from './routes/push.js';

declare module 'fastify' {
  interface FastifyRequest {
    authenticated: boolean;
  }
  interface FastifyContextConfig {
    /** Route reachable without a session. Every other /api route requires one. */
    public?: boolean;
  }
}

export interface BuildAppOptions {
  config: Config;
  db: Db;
  now?: () => number;
  logger?: boolean;
  /** Replaces the real Web Push sender (tests). */
  pushSender?: PushSender;
  /** Sends the reminders on time. Off in tests, on in production. */
  scheduleReminders?: boolean;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

// Files that must always be revalidated, so that a new deployment is picked up.
// push-sw.js is imported by sw.js: the browser checks it for updates through the HTTP cache.
const NO_CACHE = /(^|\/)(index\.html|sw\.js|push-sw\.js|registerSW\.js|manifest\.webmanifest)$/;

export async function buildApp({
  config,
  db,
  now = Date.now,
  logger = false,
  pushSender,
  scheduleReminders = false,
}: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger && {
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    },
    // Trust exactly `trustProxy` reverse proxies for the client IP (used by the rate limit).
    trustProxy: (_address: string, hop: number) => hop < config.trustProxy,
    bodyLimit: 1024 * 1024,
  });

  const sessions = createSessionStore(db, now);
  const passkeys = createPasskeyStore(db);
  const backups = createBackupStore(config.backupDir, now);
  const push = createPushStore(db, now);
  const send = pushSender ?? (config.vapid ? createWebPushSender(config.vapid) : undefined);

  await app.register(cookie, { secret: config.sessionSecret });
  await app.register(rateLimit, { global: false });

  app.decorateRequest('authenticated', false);

  app.addHook('onSend', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    if (config.secureCookies) {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
  });

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;

    // Cross-site request forgery: state-changing calls must come from the app itself.
    if (!SAFE_METHODS.has(request.method) && request.headers.origin !== config.appOrigin) {
      return reply.code(403).send({ error: 'Origine refusée' });
    }

    const token = readSessionToken(request);
    if (token) {
      const { valid, refreshed } = sessions.touch(token);
      request.authenticated = valid;
      if (refreshed) setSessionCookie(reply, config, token);
    }

    if (!request.authenticated && !request.routeOptions.config.public) {
      return reply.code(401).send({ error: 'Connexion requise' });
    }
  });

  await app.register(healthRoutes);
  await app.register(authRoutes({ config, sessions, passkeys, now }));
  await app.register(backupRoutes(backups));
  await app.register(pushRoutes({ store: push, vapid: config.vapid, send }));

  if (scheduleReminders && send) {
    const stop = startReminderScheduler(push, send, now, (error) =>
      app.log.error({ err: error }, 'reminders failed'),
    );
    app.addHook('onClose', async () => stop());
  }

  if (config.webDist) {
    await app.register(fastifyStatic, {
      root: config.webDist,
      wildcard: false,
      // Our own Cache-Control below; @fastify/static must not overwrite it.
      cacheControl: false,
      setHeaders(reply, path) {
        const normalized = path.replaceAll('\\', '/');
        if (NO_CACHE.test(normalized)) reply.header('Cache-Control', 'no-cache');
        else if (normalized.includes('/assets/')) {
          reply.header('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    const isPage = request.method === 'GET' && !request.url.startsWith('/api/');
    if (config.webDist && isPage) {
      // Single-page app: every unknown page path gets the app shell.
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Introuvable' });
  });

  return app;
}
