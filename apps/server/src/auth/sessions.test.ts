import { describe, expect, it } from 'vitest';
import { openDb } from '../db';
import { createChallengeStore } from './passkeys';
import { createSessionStore, SESSION_DURATION_MS } from './sessions';

const DAY = 24 * 60 * 60 * 1000;

function setup() {
  let t = Date.UTC(2027, 0, 1);
  const clock = {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
  const store = createSessionStore(openDb(':memory:'), clock.now);
  return { store, clock };
}

describe('session store', () => {
  it('accepts a freshly created session', () => {
    const { store } = setup();
    const token = store.create('test');
    expect(store.touch(token)).toEqual({ valid: true, refreshed: false });
  });

  it('rejects an unknown token', () => {
    const { store } = setup();
    expect(store.touch('inconnu').valid).toBe(false);
  });

  it('expires a session left unused for a year', () => {
    const { store, clock } = setup();
    const token = store.create(undefined);
    clock.advance(SESSION_DURATION_MS);
    expect(store.touch(token).valid).toBe(false);
  });

  it('slides the expiry when the session is used', () => {
    const { store, clock } = setup();
    const token = store.create(undefined);
    clock.advance(300 * DAY);
    expect(store.touch(token)).toEqual({ valid: true, refreshed: true });
    clock.advance(300 * DAY);
    expect(store.touch(token).valid).toBe(true);
  });

  it('refreshes at most once a day', () => {
    const { store, clock } = setup();
    const token = store.create(undefined);
    clock.advance(DAY);
    expect(store.touch(token).refreshed).toBe(true);
    clock.advance(DAY / 2);
    expect(store.touch(token).refreshed).toBe(false);
  });

  it('revokes a session', () => {
    const { store } = setup();
    const token = store.create(undefined);
    store.revoke(token);
    expect(store.touch(token).valid).toBe(false);
  });
});

describe('challenge store', () => {
  it('accepts a challenge only once', () => {
    const challenges = createChallengeStore(() => 0);
    challenges.remember('abc');
    expect(challenges.consume('abc')).toBe(true);
    expect(challenges.consume('abc')).toBe(false);
  });

  it('rejects an unknown or expired challenge', () => {
    let t = 0;
    const challenges = createChallengeStore(() => t, 1000);
    challenges.remember('abc');
    expect(challenges.consume('xyz')).toBe(false);
    t = 1000;
    expect(challenges.consume('abc')).toBe(false);
  });
});
