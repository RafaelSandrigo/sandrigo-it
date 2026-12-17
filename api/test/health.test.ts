import { describe, expect, it } from 'vitest';
import { useTestApp } from './support/test-app.js';

let databaseCheck: () => Promise<boolean> = async () => true;
const ctx = useTestApp({ checkDatabase: () => databaseCheck() });

describe('GET /api/health', () => {
  it('responde 200 quando o banco responde', async () => {
    databaseCheck = async () => true;

    const response = await ctx.app.request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('responde 503 quando o banco não responde', async () => {
    databaseCheck = async () => false;

    const response = await ctx.app.request('/api/health');

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'unavailable' });
  });

  it('responde 503 quando a verificação do banco falha', async () => {
    databaseCheck = async () => {
      throw new Error('connection refused');
    };

    const response = await ctx.app.request('/api/health');

    expect(response.status).toBe(503);
  });
});

describe('rotas desconhecidas', () => {
  it('responde 404 em JSON', async () => {
    const response = await ctx.app.request('/api/nao-existe');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});
