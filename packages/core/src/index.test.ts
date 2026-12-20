import { describe, expect, it } from 'vitest';
import { APP_TIME_ZONE, MAX_STREAK_JOKERS } from './index';

describe('core constants', () => {
  it('uses the Paris time zone', () => {
    expect(APP_TIME_ZONE).toBe('Europe/Paris');
  });

  it('caps the joker reserve at 3', () => {
    expect(MAX_STREAK_JOKERS).toBe(3);
  });
});
