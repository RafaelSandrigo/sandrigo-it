import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { silentLogger } from './support/logger.js';

function appWithDatabase(check: () => Promise<boolean>) {
  return createApp({ logger: silentLogger, checkDatabase: check });
}

describe('GET /api/health', () => {
  it('responde 200 quando o banco responde', async () => {
    const response = await appWithDatabase(async () => true).request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('responde 503 quando o banco não responde', async () => {
    const response = await appWithDatabase(async () => false).request('/api/health');

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'unavailable' });
  });

  it('responde 503 quando a verificação do banco falha', async () => {
    const failing = async (): Promise<boolean> => {
      throw new Error('connection refused');
    };

    const response = await appWithDatabase(failing).request('/api/health');

    expect(response.status).toBe(503);
  });
});

describe('rotas desconhecidas', () => {
  it('responde 404 em JSON', async () => {
    const response = await appWithDatabase(async () => true).request('/api/nao-existe');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});
