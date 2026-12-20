import type { FastifyPluginAsync } from 'fastify';
import type { BackupStore } from '../backups.js';

const BASE64 = { type: 'string', pattern: '^[A-Za-z0-9+/_=-]+$' } as const;

/** What the phone sends: an AES-GCM ciphertext and how to derive its key. Nothing readable. */
const envelopeSchema = {
  type: 'object',
  required: ['format', 'version', 'kdf', 'iv', 'data'],
  additionalProperties: false,
  properties: {
    format: { const: 'tonus-backup-encrypted' },
    version: { const: 1 },
    kdf: {
      type: 'object',
      required: ['name', 'hash', 'iterations', 'salt'],
      additionalProperties: false,
      properties: {
        name: { const: 'PBKDF2' },
        hash: { const: 'SHA-256' },
        iterations: { type: 'integer', minimum: 1, maximum: 10_000_000 },
        salt: { ...BASE64, maxLength: 64 },
      },
    },
    iv: { ...BASE64, maxLength: 32 },
    data: BASE64,
  },
} as const;

export function backupRoutes(store: BackupStore): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/api/backups',
      {
        bodyLimit: 10 * 1024 * 1024 /* = client_max_body_size in docker/nginx */,
        schema: { body: envelopeSchema },
      },
      async (request) => store.save(request.body),
    );

    app.get('/api/backups', async () => ({ backups: store.list() }));

    app.get<{ Params: { date: string } }>('/api/backups/:date', async (request, reply) => {
      const body = store.read(request.params.date);
      if (body === undefined) return reply.code(404).send({ error: 'Sauvegarde introuvable' });
      return reply.type('application/json').header('Cache-Control', 'no-store').send(body);
    });
  };
}
