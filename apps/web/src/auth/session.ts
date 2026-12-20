import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { api, ApiError, post } from '../api';

/**
 * The app must open offline, when the server cannot confirm the session.
 * This flag remembers that this device has signed in; the httpOnly cookie remains
 * the only proof of identity for the server.
 */
const DEVICE_FLAG = 'libero.signedIn';

export const rememberedSignIn = () => localStorage.getItem(DEVICE_FLAG) === '1';

function remember(signedIn: boolean) {
  if (signedIn) localStorage.setItem(DEVICE_FLAG, '1');
  else localStorage.removeItem(DEVICE_FLAG);
}

export interface SessionState {
  signedIn: boolean;
  /** Undefined when offline or not signed in. */
  passkeys: number | undefined;
}

/** Asks the server; falls back to the device flag when the server is out of reach. */
export async function checkSession(): Promise<SessionState> {
  try {
    const me = await api<{ authenticated: boolean; passkeys?: number }>('/auth/me');
    remember(me.authenticated);
    return { signedIn: me.authenticated, passkeys: me.passkeys };
  } catch (error) {
    // A 4xx is an answer from our server. No network or a 5xx (server down behind
    // the proxy) says nothing about the session: trust the device flag.
    if (error instanceof ApiError && error.status < 500) {
      remember(false);
      return { signedIn: false, passkeys: undefined };
    }
    return { signedIn: rememberedSignIn(), passkeys: undefined };
  }
}

export async function signInWithPassword(password: string) {
  await post('/auth/password', { password });
  remember(true);
}

export async function signInWithPasskey() {
  const optionsJSON = await post<PublicKeyCredentialRequestOptionsJSON>(
    '/auth/passkey/login/options',
  );
  const response = await startAuthentication({ optionsJSON });
  await post('/auth/passkey/login/verify', response);
  remember(true);
}

export async function registerPasskey() {
  const optionsJSON = await post<PublicKeyCredentialCreationOptionsJSON>(
    '/auth/passkey/register/options',
  );
  const response = await startRegistration({ optionsJSON });
  await post('/auth/passkey/register/verify', response);
}

export async function signOut() {
  await post('/auth/logout').catch(() => undefined);
  remember(false);
}
