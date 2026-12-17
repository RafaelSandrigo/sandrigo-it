import { Hono } from 'hono';

export function healthRoutes(checkDatabase: () => Promise<boolean>): Hono {
  const routes = new Hono();

  routes.get('/', async (c) => {
    const healthy = await checkDatabase().catch(() => false);
    if (!healthy) {
      return c.json({ status: 'unavailable' }, 503);
    }
    return c.json({ status: 'ok' });
  });

  return routes;
}
