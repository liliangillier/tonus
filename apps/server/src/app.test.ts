import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { hashPassword } from './auth/password';
import { loadConfig } from './config';
import { openDb } from './db';
import { SESSION_COOKIE } from './routes/auth';

const ORIGIN = 'https://tonus.example.fr';
const PASSWORD = 'correct horse battery staple';
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

let app: FastifyInstance;
afterEach(async () => {
  await app?.close();
});

async function start(env: Record<string, string> = {}) {
  const config = loadConfig({
    APP_ORIGIN: ORIGIN,
    SESSION_SECRET: 's'.repeat(40),
    APP_PASSWORD_HASH: passwordHash,
    DATA_DIR: mkdtempSync(join(tmpdir(), 'tonus-data-')),
    ...env,
  });
  app = await buildApp({ config, db: openDb(':memory:') });
  return app;
}

function sessionCookie(res: LightMyRequestResponse) {
  return res.cookies.find((c) => c.name === SESSION_COOKIE);
}

async function login(password = PASSWORD) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/password',
    headers: { origin: ORIGIN },
    payload: { password },
  });
}

describe('GET /api/health', () => {
  it('answers without a session', async () => {
    await start();
    const res = await app.inject('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });
});

describe('authentication', () => {
  it('reports an anonymous visitor as not authenticated', async () => {
    await start();
    const res = await app.inject('/api/auth/me');
    expect(res.json()).toEqual({ authenticated: false });
  });

  it('protects every non-public route', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/passkey/register/options',
      headers: { origin: ORIGIN },
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects a wrong password without setting a cookie', async () => {
    await start();
    const res = await login('mauvais');
    expect(res.statusCode).toBe(401);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('opens a long, httpOnly, strict session with the right password', async () => {
    await start();
    const res = await login();
    expect(res.statusCode).toBe(200);
    const cookie = sessionCookie(res);
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/api',
      maxAge: 365 * 24 * 60 * 60,
    });

    const me = await app.inject({
      url: '/api/auth/me',
      cookies: { [SESSION_COOKIE]: cookie!.value },
    });
    expect(me.json()).toEqual({ authenticated: true, passkeys: 0 });
  });

  it('ignores a tampered cookie', async () => {
    await start();
    const cookie = sessionCookie(await login())!;
    const me = await app.inject({
      url: '/api/auth/me',
      cookies: { [SESSION_COOKIE]: cookie.value.slice(0, -2) + 'xx' },
    });
    expect(me.json()).toEqual({ authenticated: false });
  });

  it('closes the session on logout', async () => {
    await start();
    const cookies = { [SESSION_COOKIE]: sessionCookie(await login())!.value };
    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { origin: ORIGIN },
      cookies,
    });
    expect(out.statusCode).toBe(200);
    expect((await app.inject({ url: '/api/auth/me', cookies })).json()).toEqual({
      authenticated: false,
    });
  });

  it('limits password attempts', async () => {
    await start();
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await login('mauvais')).statusCode);
    expect(codes).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('gives passkey registration options once logged in', async () => {
    await start();
    const cookies = { [SESSION_COOKIE]: sessionCookie(await login())!.value };
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/passkey/register/options',
      headers: { origin: ORIGIN },
      cookies,
    });
    expect(res.statusCode).toBe(200);
    const options = res.json();
    expect(options.rp).toEqual({ name: 'Tonus', id: 'tonus.example.fr' });
    expect(options.challenge).toEqual(expect.any(String));
    expect(options.authenticatorSelection.residentKey).toBe('required');
  });

  it('gives passkey login options without a session', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/passkey/login/options',
      headers: { origin: ORIGIN },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ rpId: 'tonus.example.fr', userVerification: 'required' });
  });

  it('refuses an unknown passkey', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/passkey/login/verify',
      headers: { origin: ORIGIN },
      payload: { id: 'inconnue', rawId: 'inconnue', type: 'public-key', response: {} },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('cross-site protection', () => {
  it('refuses a state-changing request without Origin', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      payload: { password: PASSWORD },
    });
    expect(res.statusCode).toBe(403);
  });

  it('refuses a state-changing request from another origin', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/password',
      headers: { origin: 'https://evil.example.com' },
      payload: { password: PASSWORD },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('static front-end', () => {
  function webDist() {
    const dir = mkdtempSync(join(tmpdir(), 'tonus-web-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Tonus</title>');
    writeFileSync(join(dir, 'sw.js'), 'self.addEventListener("install", () => {});');
    writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log(1);');
    return dir;
  }

  it('serves the app shell for unknown pages', async () => {
    await start({ WEB_DIST: webDist() });
    const res = await app.inject('/progres');
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Tonus</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('never caches the service worker and caches hashed assets forever', async () => {
    await start({ WEB_DIST: webDist() });
    expect((await app.inject('/sw.js')).headers['cache-control']).toBe('no-cache');
    expect((await app.inject('/assets/app-abc123.js')).headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('answers 404 in JSON for an unknown API route', async () => {
    await start({ WEB_DIST: webDist() });
    const cookies = { [SESSION_COOKIE]: sessionCookie(await login())!.value };
    const res = await app.inject({ url: '/api/nope', cookies });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'Introuvable' });
  });
});
