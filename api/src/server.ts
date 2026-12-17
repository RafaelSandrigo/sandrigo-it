import { serve } from '@hono/node-server';
import sharp from 'sharp';
import { createApp } from './app.js';
import { createCardRepository } from './cards/repository.js';
import { loadConfig } from './config.js';
import { connectDatabase } from './db/client.js';
import { createImageService } from './images/image-service.js';
import { createDiskImageStorage } from './images/storage.js';
import { createLogger } from './logger.js';

// O container tem 256 MB: cache pequeno da libvips e uma conversão por vez.
sharp.cache({ memory: 32 });
sharp.concurrency(1);

const config = loadConfig();
const logger = createLogger(config.logLevel);
const database = connectDatabase(config.database);
const app = createApp({
  logger,
  checkDatabase: database.ping,
  cards: createCardRepository(database.db),
  images: createImageService(createDiskImageStorage(config.uploadsDir)),
});

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  logger.info({ event: 'server.started', port: info.port });
});

// docker stop manda SIGTERM: termina as requisições em andamento e fecha o pool antes de sair.
function shutdown(signal: string): void {
  logger.info({ event: 'server.stopping', signal });
  server.close(() => {
    database.close().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
