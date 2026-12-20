import { join } from 'node:path';

export interface Config {
  /** Public origin of the app, e.g. https://tonus.example.fr. Also the passkey relying party. */
  appOrigin: string;
  /** Passkey relying party ID: the host name of appOrigin. */
  rpId: string;
  /** Secret used to sign the session cookie. */
  sessionSecret: string;
  /** Hash of the single user's password, produced by `pnpm --filter @tonus/server hash-password`. */
  passwordHash: string;
  /** Folder holding the SQLite database (sessions, passkeys) and the backups. */
  dataDir: string;
  backupDir: string;
  port: number;
  host: string;
  /** Number of reverse proxies in front of the server (0 when exposed directly). */
  trustProxy: number;
  /** Folder of the built front-end, served as static files. Undefined in development. */
  webDist: string | undefined;
  /** Secure cookies require HTTPS; disabled only for local development over http. */
  secureCookies: boolean;
  /** Web Push keys. Undefined when not configured: reminders are then off. */
  vapid: VapidConfig | undefined;
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  /** mailto: or https: contact given to the push services. */
  subject: string;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

type Env = Record<string, string | undefined>;

function required(env: Env, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new ConfigError(`Variable d'environnement manquante : ${key}`);
  return value;
}

function integer(env: Env, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new ConfigError(`${key} doit être un entier positif (reçu : ${raw})`);
  }
  return value;
}

function loadVapid(env: Env): VapidConfig | undefined {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey && !privateKey) return undefined;
  if (!publicKey || !privateKey) {
    throw new ConfigError('VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY vont ensemble');
  }
  // P-256 keys, base64url: 65 bytes for the public key, 32 for the private one.
  if (!/^[\w-]{87}$/.test(publicKey) || !/^[\w-]{43}$/.test(privateKey)) {
    throw new ConfigError('Clés VAPID illisibles : regénère-les avec la commande de .env.example');
  }
  const subject = required(env, 'VAPID_SUBJECT');
  if (!/^(mailto:[^@\s<>]+@[^@\s<>]+|https:\/\/\S+)$/.test(subject)) {
    throw new ConfigError('VAPID_SUBJECT doit être mailto:ton-email ou une URL https');
  }
  return { publicKey, privateKey, subject };
}

export function loadConfig(env: Env = process.env): Config {
  const appOrigin = required(env, 'APP_ORIGIN').replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(appOrigin);
  } catch {
    throw new ConfigError(`APP_ORIGIN n'est pas une URL valide : ${appOrigin}`);
  }
  if (url.origin !== appOrigin) {
    throw new ConfigError(`APP_ORIGIN doit être une origine seule, sans chemin : ${appOrigin}`);
  }
  const isLocalhost = url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !isLocalhost) {
    throw new ConfigError('APP_ORIGIN doit être en https (sauf localhost)');
  }

  const sessionSecret = required(env, 'SESSION_SECRET');
  if (sessionSecret.length < 32) {
    throw new ConfigError('SESSION_SECRET doit faire au moins 32 caractères');
  }

  const passwordHash = required(env, 'APP_PASSWORD_HASH');
  if (!/^scrypt[:$]\d+[:$]\d+[:$]\d+[:$][\w-]+[:$][\w-]{43}$/.test(passwordHash)) {
    throw new ConfigError(
      'APP_PASSWORD_HASH doit venir de `pnpm --filter @tonus/server hash-password`',
    );
  }

  const dataDir = env.DATA_DIR?.trim() || '/data';

  return {
    appOrigin,
    rpId: url.hostname,
    sessionSecret,
    passwordHash,
    dataDir,
    backupDir: env.BACKUP_DIR?.trim() || join(dataDir, 'backups'),
    port: integer(env, 'PORT', 3000),
    host: env.HOST?.trim() || '0.0.0.0',
    trustProxy: integer(env, 'TRUST_PROXY', 0),
    webDist: env.WEB_DIST?.trim() || undefined,
    secureCookies: url.protocol === 'https:',
    vapid: loadVapid(env),
  };
}
