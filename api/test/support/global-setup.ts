// Aplica as migrations no banco modboard_test uma vez, antes de todos os arquivos de teste.
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { loadConfig } from '../../src/config.js';
import { connectDatabase } from '../../src/db/client.js';

export default async function setup(): Promise<void> {
  const database = connectDatabase(loadConfig().database, 1);
  try {
    await migrate(database.db, { migrationsFolder: 'drizzle' });
  } finally {
    await database.close();
  }
}
