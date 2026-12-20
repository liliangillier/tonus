import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { createHash } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { createChallengeStore, type PasskeyStore } from '../auth/passkeys.js';
import { verifyPassword } from '../auth/password.js';
import { SESSION_DURATION_MS, type SessionStore } from '../auth/sessions.js';
import type { Config } from '../config.js';

export const SESSION_COOKIE = 'libero_session';

// The app has a single user: a fixed WebAuthn user handle is enough.
const USER_ID = new Uint8Array(createHash('sha256').update('libero-user').digest().subarray(0, 16));

export interface AuthDeps {
  config: Config;
  sessions: SessionStore;
  passkeys: PasskeyStore;
  now: () => number;
}

const loginRateLimit = { max: 5, timeWindow: '1 minute' };

export function readSessionToken(request: FastifyRequest): string | undefined {
  const raw = request.cookies[SESSION_COOKIE];
  if (!raw) return undefined;
  const { valid, value } = request.unsignCookie(raw);
  return valid && value ? value : undefined;
}

export function setSessionCookie(reply: FastifyReply, config: Config, token: string) {
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/api',
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'strict',
    signed: true,
    maxAge: SESSION_DURATION_MS / 1000,
  });
}

export function authRoutes({ config, sessions, passkeys, now }: AuthDeps): FastifyPluginAsync {
  const registrationChallenges = createChallengeStore(now);
  const loginChallenges = createChallengeStore(now);

  const startSession = (request: FastifyRequest, reply: FastifyReply) => {
    setSessionCookie(reply, config, sessions.create(request.headers['user-agent']));
  };

  return async (app) => {
    app.get('/api/auth/me', { config: { public: true } }, async (request) => ({
      authenticated: request.authenticated,
      ...(request.authenticated ? { passkeys: passkeys.count() } : {}),
    }));

    app.post<{ Body: { password: string } }>(
      '/api/auth/password',
      {
        config: { public: true, rateLimit: loginRateLimit },
        schema: {
          body: {
            type: 'object',
            required: ['password'],
            additionalProperties: false,
            properties: { password: { type: 'string', minLength: 1, maxLength: 256 } },
          },
        },
      },
      async (request, reply) => {
        if (!(await verifyPassword(request.body.password, config.passwordHash))) {
          return reply.code(401).send({ error: 'Mot de passe incorrect' });
        }
        startSession(request, reply);
        return { authenticated: true };
      },
    );

    app.post('/api/auth/logout', { config: { public: true } }, async (request, reply) => {
      const token = readSessionToken(request);
      if (token) sessions.revoke(token);
      reply.clearCookie(SESSION_COOKIE, { path: '/api' });
      return { authenticated: false };
    });

    // Passkey registration: only once logged in (with the password the first time).
    app.post('/api/auth/passkey/register/options', async () => {
      const options = await generateRegistrationOptions({
        rpName: 'Libéro',
        rpID: config.rpId,
        userName: 'libero',
        userDisplayName: 'Libéro',
        userID: USER_ID,
        attestationType: 'none',
        excludeCredentials: passkeys.list().map(({ id, transports }) => ({
          id,
          ...(transports ? { transports } : {}),
        })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      });
      registrationChallenges.remember(options.challenge);
      return options;
    });

    app.post<{ Body: RegistrationResponseJSON }>(
      '/api/auth/passkey/register/verify',
      { schema: { body: { type: 'object', required: ['id', 'response'] } } },
      async (request, reply) => {
        try {
          const { verified, registrationInfo } = await verifyRegistrationResponse({
            response: request.body,
            expectedChallenge: (challenge) => registrationChallenges.consume(challenge),
            expectedOrigin: config.appOrigin,
            expectedRPID: config.rpId,
          });
          if (!verified) throw new Error('Registration not verified');
          passkeys.add(registrationInfo.credential, now());
          return { registered: true };
        } catch (error) {
          request.log.warn({ err: error }, 'passkey registration failed');
          return reply.code(400).send({ error: "La passkey n'a pas pu être enregistrée" });
        }
      },
    );

    app.post(
      '/api/auth/passkey/login/options',
      { config: { public: true, rateLimit: { max: 20, timeWindow: '1 minute' } } },
      async () => {
        const options = await generateAuthenticationOptions({
          rpID: config.rpId,
          allowCredentials: passkeys.list().map(({ id, transports }) => ({
            id,
            ...(transports ? { transports } : {}),
          })),
          userVerification: 'required',
        });
        loginChallenges.remember(options.challenge);
        return options;
      },
    );

    app.post<{ Body: AuthenticationResponseJSON }>(
      '/api/auth/passkey/login/verify',
      {
        config: { public: true, rateLimit: loginRateLimit },
        schema: { body: { type: 'object', required: ['id', 'response'] } },
      },
      async (request, reply) => {
        const credential = passkeys.get(request.body.id);
        if (!credential) return reply.code(401).send({ error: 'Passkey inconnue' });
        try {
          const { verified, authenticationInfo } = await verifyAuthenticationResponse({
            response: request.body,
            expectedChallenge: (challenge) => loginChallenges.consume(challenge),
            expectedOrigin: config.appOrigin,
            expectedRPID: config.rpId,
            credential,
          });
          if (!verified) throw new Error('Authentication not verified');
          passkeys.updateCounter(credential.id, authenticationInfo.newCounter, now());
        } catch (error) {
          request.log.warn({ err: error }, 'passkey login failed');
          return reply.code(401).send({ error: 'Connexion par passkey refusée' });
        }
        startSession(request, reply);
        return { authenticated: true };
      },
    );
  };
}
