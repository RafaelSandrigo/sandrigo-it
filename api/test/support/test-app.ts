import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Hono } from 'hono';
import { afterAll, afterEach, beforeEach } from 'vitest';
import { createApp } from '../../src/app.js';
import { createCardRepository } from '../../src/cards/repository.js';
import { loadConfig } from '../../src/config.js';
import { connectDatabase, type Database } from '../../src/db/client.js';
import { createImageService } from '../../src/images/image-service.js';
import { createDiskImageStorage } from '../../src/images/storage.js';
import { silentLogger } from './logger.js';

export interface TestContext {
  app: Hono;
  database: Database;
  uploadsDir: string;
  listUploads: () => Promise<string[]>;
}

/**
 * App completo contra o banco modboard_test e um diretório temporário de uploads, recriados a cada teste.
 * Os arquivos de teste rodam em sequência (vitest.config.ts): todos usam o mesmo banco.
 */
export function useTestApp(options: { checkDatabase?: () => Promise<boolean> } = {}): TestContext {
  const database = connectDatabase(loadConfig().database, 2);
  const context = { database } as TestContext;

  beforeEach(async () => {
    await database.sql`truncate table card_dependencies, votes, cards`;
    context.uploadsDir = await mkdtemp(join(tmpdir(), 'modboard-uploads-'));
    context.listUploads = async () => (await readdir(context.uploadsDir)).sort();
    context.app = createApp({
      logger: silentLogger,
      checkDatabase: options.checkDatabase ?? database.ping,
      cards: createCardRepository(database.db),
      images: createImageService(createDiskImageStorage(context.uploadsDir)),
    });
  });

  afterEach(async () => {
    await rm(context.uploadsDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await database.close();
  });

  return context;
}
