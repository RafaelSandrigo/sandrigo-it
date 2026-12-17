import { Hono } from 'hono';
import type { Logger } from 'pino';
import type { CardRepository } from './cards/repository.js';
import { DependencyCycleError, UnknownDependencyError } from './cards/errors.js';
import { ImageTooLargeError, NotFoundError, ValidationError } from './http/errors.js';
import type { ImageService } from './images/image-service.js';
import { InvalidImageError } from './images/processor.js';
import { cardRoutes } from './routes/cards.js';
import { healthRoutes } from './routes/health.js';

export interface AppDeps {
  logger: Logger;
  checkDatabase: () => Promise<boolean>;
  cards: CardRepository;
  images: ImageService;
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.use(async (c, next) => {
    const startedAt = performance.now();
    await next();
    // O healthcheck do container roda a cada 30 s: registrá-lo só gera ruído.
    if (c.req.path === '/api/health' && c.res.ok) {
      return;
    }
    deps.logger.info({
      event: 'http.request',
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Math.round(performance.now() - startedAt),
    });
  });

  app.route('/api/health', healthRoutes(deps.checkDatabase));
  app.route('/api/cards', cardRoutes(deps));

  app.notFound((c) => c.json({ error: 'not_found' }, 404));

  // Único lugar em que os erros das rotas viram resposta HTTP.
  app.onError((error, c) => {
    if (error instanceof ValidationError) {
      return c.json({ error: 'invalid_input', fields: error.fields }, 400);
    }
    if (error instanceof UnknownDependencyError) {
      return c.json({ error: 'invalid_input', fields: ['dependsOn'] }, 400);
    }
    if (error instanceof DependencyCycleError) {
      return c.json({ error: 'dependency_cycle' }, 409);
    }
    if (error instanceof NotFoundError) {
      return c.json({ error: 'not_found' }, 404);
    }
    if (error instanceof ImageTooLargeError) {
      return c.json({ error: 'image_too_large' }, 413);
    }
    if (error instanceof InvalidImageError) {
      deps.logger.info({ event: 'image.rejected', reason: error.message });
      return c.json({ error: 'invalid_image' }, 422);
    }
    deps.logger.error({ event: 'http.unhandled_error', err: error, path: c.req.path });
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}
