import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function mockFetch(handler: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(handler));
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('asks to sign in on a new device', async () => {
    mockFetch(() => json({ authenticated: false }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Libéro' })).toBeTruthy();
    expect(screen.getByLabelText('Mot de passe')).toBeTruthy();
  });

  it('opens the app when the session is valid, and remembers the device', async () => {
    mockFetch(() => json({ authenticated: true, passkeys: 1 }));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeTruthy();
    expect(localStorage.getItem('libero.signedIn')).toBe('1');
  });

  it('suggests a passkey when none is registered', async () => {
    mockFetch(() => json({ authenticated: true, passkeys: 0 }));
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Créer une passkey' })).toBeTruthy();
  });

  it('opens offline on a device that already signed in', async () => {
    localStorage.setItem('libero.signedIn', '1');
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui' })).toBeTruthy();
  });

  it('keeps the device signed in when the server is down', async () => {
    localStorage.setItem('libero.signedIn', '1');
    mockFetch(() => json({}, 502));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Aujourd’hui' })).toBeTruthy();
  });

  it('asks to sign in offline on a device that never signed in', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<App />);
    expect(await screen.findByLabelText('Mot de passe')).toBeTruthy();
  });

  it('forgets the device when the server says the session is gone', async () => {
    localStorage.setItem('libero.signedIn', '1');
    mockFetch(() => json({ authenticated: false }));
    render(<App />);
    expect(await screen.findByLabelText('Mot de passe')).toBeTruthy();
    expect(localStorage.getItem('libero.signedIn')).toBeNull();
  });
});
