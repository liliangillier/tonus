import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config';

const base = {
  APP_ORIGIN: 'https://tonus.example.fr',
  SESSION_SECRET: 'x'.repeat(32),
  APP_PASSWORD_HASH: `scrypt:131072:8:1:c2FsdHNhbHRzYWx0c2FsdA:${'h'.repeat(43)}`,
};

describe('loadConfig', () => {
  it('reads a complete environment with defaults', () => {
    const config = loadConfig(base);
    expect(config.appOrigin).toBe('https://tonus.example.fr');
    expect(config.rpId).toBe('tonus.example.fr');
    expect(config.dataDir).toBe('/data');
    expect(config.port).toBe(3000);
    expect(config.trustProxy).toBe(0);
    expect(config.secureCookies).toBe(true);
    expect(config.webDist).toBeUndefined();
  });

  it('strips a trailing slash from APP_ORIGIN', () => {
    expect(loadConfig({ ...base, APP_ORIGIN: 'https://tonus.example.fr/' }).appOrigin).toBe(
      'https://tonus.example.fr',
    );
  });

  it.each(['APP_ORIGIN', 'SESSION_SECRET', 'APP_PASSWORD_HASH'])('requires %s', (key) => {
    expect(() => loadConfig({ ...base, [key]: undefined })).toThrow(ConfigError);
    expect(() => loadConfig({ ...base, [key]: '  ' })).toThrow(ConfigError);
  });

  it('refuses plain http except on localhost', () => {
    expect(() => loadConfig({ ...base, APP_ORIGIN: 'http://tonus.example.fr' })).toThrow(/https/);
    const local = loadConfig({ ...base, APP_ORIGIN: 'http://localhost:5173' });
    expect(local.rpId).toBe('localhost');
    expect(local.secureCookies).toBe(false);
  });

  it('refuses an origin with a path', () => {
    expect(() => loadConfig({ ...base, APP_ORIGIN: 'https://example.fr/app' })).toThrow(
      ConfigError,
    );
  });

  it('refuses a short session secret', () => {
    expect(() => loadConfig({ ...base, SESSION_SECRET: 'short' })).toThrow(/32/);
  });

  it('refuses a password hash in the wrong format', () => {
    expect(() => loadConfig({ ...base, APP_PASSWORD_HASH: 'motdepasse' })).toThrow(ConfigError);
  });

  it('accepts the older $-separated hash format', () => {
    const legacy = base.APP_PASSWORD_HASH.replaceAll(':', '$');
    expect(loadConfig({ ...base, APP_PASSWORD_HASH: legacy }).passwordHash).toBe(legacy);
  });

  it('refuses a hash truncated by Docker Compose interpolating its $ signs', () => {
    // `scrypt$131072$8$1$salt$hash` unquoted in .env: Compose drops `$salt` and `$hash`.
    expect(() => loadConfig({ ...base, APP_PASSWORD_HASH: 'scrypt$131072$8$1' })).toThrow(
      ConfigError,
    );
  });

  it('refuses a non-numeric port', () => {
    expect(() => loadConfig({ ...base, PORT: 'abc' })).toThrow(/PORT/);
  });
});
