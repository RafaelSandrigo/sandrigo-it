import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_DATABASE: z.string().min(1),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  UPLOADS_DIR: z.string().min(1).default('/var/modboard/uploads'),
});

export type LogLevel = (typeof LOG_LEVELS)[number];

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}

export interface Config {
  port: number;
  logLevel: LogLevel;
  uploadsDir: string;
  database: DatabaseConfig;
}

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    // Só os nomes das variáveis: os valores podem ser segredos.
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid configuration: expected valid values for ${fields}`);
  }
  const vars = parsed.data;
  return {
    port: vars.PORT,
    logLevel: vars.LOG_LEVEL,
    uploadsDir: vars.UPLOADS_DIR,
    database: {
      host: vars.DB_HOST,
      port: vars.DB_PORT,
      database: vars.DB_DATABASE,
      username: vars.DB_USERNAME,
      password: vars.DB_PASSWORD,
    },
  };
}
