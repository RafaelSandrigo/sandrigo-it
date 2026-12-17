import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import type { DatabaseConfig } from '../config.js';
import * as schema from './schema.js';

export interface Database {
  db: PostgresJsDatabase<typeof schema>;
  sql: Sql;
  ping: () => Promise<boolean>;
  close: () => Promise<void>;
}

export function connectDatabase(config: DatabaseConfig, maxConnections = 5): Database {
  const sql = postgres({
    host: config.host,
    port: config.port,
    database: config.database,
    username: config.username,
    password: config.password,
    max: maxConnections,
    // Sem o NOTICE do Postgres no stdout: os logs da API são só JSON.
    onnotice: () => {},
  });
  return {
    db: drizzle(sql, { schema }),
    sql,
    ping: async () => (await sql`select 1 as ok`).length === 1,
    close: () => sql.end({ timeout: 5 }),
  };
}
