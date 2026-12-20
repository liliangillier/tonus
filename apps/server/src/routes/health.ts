import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/health', { config: { public: true } }, async () => ({ status: 'ok' }));
};
