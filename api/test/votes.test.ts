import { describe, expect, it } from 'vitest';
import { createCard, listCards, newVoterId, vote } from './support/fixtures.js';
import { useTestApp } from './support/test-app.js';

const ctx = useTestApp();

describe('POST /api/cards/:id/vote', () => {
  it('o primeiro clique vota e o segundo retira o voto', async () => {
    const card = await createCard(ctx.app);
    const voter = newVoterId();

    const first = await vote(ctx.app, card.id, voter);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ votesCount: 1, votedByMe: true });

    const second = await vote(ctx.app, card.id, voter);
    expect(await second.json()).toEqual({ votesCount: 0, votedByMe: false });
  });

  it('conta um voto por navegador', async () => {
    const card = await createCard(ctx.app);

    await vote(ctx.app, card.id, newVoterId());
    const response = await vote(ctx.app, card.id, newVoterId());

    expect(await response.json()).toEqual({ votesCount: 2, votedByMe: true });
  });

  it('mantém a contagem certa com votos simultâneos', async () => {
    const card = await createCard(ctx.app);
    const voters = Array.from({ length: 10 }, newVoterId);

    await Promise.all(voters.map((voter) => vote(ctx.app, card.id, voter)));

    const [listed] = await listCards(ctx.app);
    expect(listed?.votesCount).toBe(10);
  });

  it.each([
    ['sem X-Voter-Id', undefined],
    ['com X-Voter-Id que não é UUID', 'abc'],
  ])('recusa voto %s com 400', async (_case, voterId) => {
    const card = await createCard(ctx.app);
    const headers: Record<string, string> = voterId ? { 'X-Voter-Id': voterId } : {};

    const response = await ctx.app.request(`/api/cards/${card.id}/vote`, { method: 'POST', headers });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: ['X-Voter-Id'] });
  });

  it('responde 404 para card apagado', async () => {
    const card = await createCard(ctx.app);
    await ctx.app.request(`/api/cards/${card.id}`, { method: 'DELETE' });

    const response = await vote(ctx.app, card.id, newVoterId());

    expect(response.status).toBe(404);
  });
});

describe('votedByMe na listagem', () => {
  it('marca só os cards em que o navegador votou', async () => {
    const voted = await createCard(ctx.app, { title: 'Votado' });
    await createCard(ctx.app, { title: 'Sem voto' });
    const voter = newVoterId();
    await vote(ctx.app, voted.id, voter);

    const mine = await listCards(ctx.app, voter);
    const someoneElse = await listCards(ctx.app, newVoterId());

    expect(mine.map((card) => [card.title, card.votedByMe])).toEqual([
      ['Votado', true],
      ['Sem voto', false],
    ]);
    expect(someoneElse.every((card) => !card.votedByMe)).toBe(true);
  });

  it('ignora um X-Voter-Id malformado na listagem', async () => {
    await createCard(ctx.app);

    const response = await ctx.app.request('/api/cards', { headers: { 'X-Voter-Id': 'abc' } });

    expect(response.status).toBe(200);
  });
});
