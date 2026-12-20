import { join } from 'node:path';
import { buildApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { openDb } from './db.js';

try {
  const config = loadConfig();
  const db = openDb(join(config.dataDir, 'app.db'));
  const app = await buildApp({ config, db, logger: true, scheduleReminders: true });

  const shutdown = async () => {
    await app.close();
    db.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  await app.listen({ port: config.port, host: config.host });
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Configuration invalide : ${error.message}`);
    process.exit(1);
  }
  throw error;
}
