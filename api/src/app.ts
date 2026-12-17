import { Hono } from 'hono';
import type { Logger } from 'pino';
import { healthRoutes } from './routes/health.js';

export interface AppDeps {
  logger: Logger;
  checkDatabase: () => Promise<boolean>;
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

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((error, c) => {
    deps.logger.error({ event: 'http.unhandled_error', err: error, path: c.req.path });
    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}
