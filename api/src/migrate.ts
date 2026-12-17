// Serviço modboard-migrate (make release, make migrate): aplica as migrations com o papel dono das tabelas
// (.env.admin). A API conecta com outro papel, que só lê e grava dados.
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { loadConfig } from './config.js';
import { connectDatabase } from './db/client.js';
import { createLogger } from './logger.js';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}: define it in .env.admin (see .env.admin.example)`);
  }
  return value;
}

const config = loadConfig();
const logger = createLogger(config.logLevel);
const database = connectDatabase(
  {
    ...config.database,
    username: requireEnv('DB_MIGRATOR_USERNAME'),
    password: requireEnv('DB_MIGRATOR_PASSWORD'),
  },
  1,
);

try {
  await migrate(database.db, { migrationsFolder: 'drizzle' });
  logger.info({ event: 'migrations.applied' });
} catch (error) {
  logger.error({ event: 'migrations.failed', err: error });
  process.exitCode = 1;
} finally {
  await database.close();
}
