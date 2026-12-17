import { describe, expect, it } from 'vitest';
import { type CardJson, cardForm, createCard, listCards } from './support/fixtures.js';
import { useTestApp } from './support/test-app.js';

const ctx = useTestApp();

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

async function patch(id: string, fields: Record<string, string>): Promise<Response> {
  return ctx.app.request(`/api/cards/${id}`, { method: 'PATCH', body: cardForm(fields) });
}

async function setDependencies(id: string, ...dependsOn: string[]): Promise<Response> {
  return patch(id, { dependsOn: dependsOn.join(',') });
}

describe('prioridade', () => {
  it('começa em média e aceita baixa e alta', async () => {
    const plain = await createCard(ctx.app);
    const urgent = await createCard(ctx.app, { priority: 'high' });

    expect(plain.priority).toBe('medium');
    expect(urgent.priority).toBe('high');
    const response = await patch(plain.id, { priority: 'low' });
    expect(((await response.json()) as CardJson).priority).toBe('low');
  });

  it('recusa prioridade desconhecida com 400', async () => {
    const card = await createCard(ctx.app);

    const response = await patch(card.id, { priority: 'urgent' });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: ['priority'] });
  });

  it('lista por prioridade, depois por votos', async () => {
    await createCard(ctx.app, { title: 'Baixa', priority: 'low' });
    const voted = await createCard(ctx.app, { title: 'Média votada' });
    await createCard(ctx.app, { title: 'Média' });
    await createCard(ctx.app, { title: 'Alta', priority: 'high' });
    await ctx.app.request(`/api/cards/${voted.id}/vote`, {
      method: 'POST',
      headers: { 'X-Voter-Id': '11111111-1111-4111-8111-111111111111' },
    });

    const titles = (await listCards(ctx.app)).map((card) => card.title);

    expect(titles).toEqual(['Alta', 'Média votada', 'Média', 'Baixa']);
  });
});

describe('dependências', () => {
  it('cria um card que depende de outros e lista as dependências', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B' });

    const c = await createCard(ctx.app, { title: 'C', dependsOn: `${a.id},${b.id}` });

    expect([...c.dependsOn].sort()).toEqual([a.id, b.id].sort());
    const listed = (await listCards(ctx.app)).find((card) => card.id === c.id);
    expect([...listed!.dependsOn].sort()).toEqual([a.id, b.id].sort());
    expect(a.dependsOn).toEqual([]);
  });

  it('troca as dependências no PATCH e as limpa com valor vazio', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B' });
    const c = await createCard(ctx.app, { title: 'C', dependsOn: a.id });

    const swapped = (await (await setDependencies(c.id, b.id)).json()) as CardJson;
    expect(swapped.dependsOn).toEqual([b.id]);

    const cleared = (await (await patch(c.id, { dependsOn: '' })).json()) as CardJson;
    expect(cleared.dependsOn).toEqual([]);
  });

  it('mantém as dependências num PATCH que não as menciona', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B', dependsOn: a.id });

    const response = await patch(b.id, { status: 'in_progress' });

    expect(((await response.json()) as CardJson).dependsOn).toEqual([a.id]);
  });

  it('ignora ids repetidos', async () => {
    const a = await createCard(ctx.app, { title: 'A' });

    const b = await createCard(ctx.app, { title: 'B', dependsOn: `${a.id},${a.id}` });

    expect(b.dependsOn).toEqual([a.id]);
  });

  it.each([
    ['um card que não existe', UNKNOWN_ID],
    ['um id malformado', 'nao-e-uuid'],
  ])('recusa depender de %s com 400', async (_case, dependency) => {
    const card = await createCard(ctx.app);

    const response = await setDependencies(card.id, dependency);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: ['dependsOn'] });
  });

  it('recusa depender de um card apagado', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B' });
    await ctx.app.request(`/api/cards/${a.id}`, { method: 'DELETE' });

    const response = await setDependencies(b.id, a.id);

    expect(response.status).toBe(400);
  });

  it('recusa um card depender de si mesmo com 409', async () => {
    const a = await createCard(ctx.app, { title: 'A' });

    const response = await setDependencies(a.id, a.id);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'dependency_cycle' });
  });

  it('recusa um ciclo indireto com 409 e não altera nada', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B', dependsOn: a.id });
    const c = await createCard(ctx.app, { title: 'C', dependsOn: b.id });

    const response = await patch(a.id, { dependsOn: c.id, title: 'A renomeado' });

    expect(response.status).toBe(409);
    const listed = (await listCards(ctx.app)).find((card) => card.id === a.id);
    expect(listed).toMatchObject({ title: 'A', dependsOn: [] });
  });

  it('some da lista de dependências quando o card de que se depende é apagado', async () => {
    const a = await createCard(ctx.app, { title: 'A' });
    const b = await createCard(ctx.app, { title: 'B', dependsOn: a.id });

    await ctx.app.request(`/api/cards/${a.id}`, { method: 'DELETE' });

    const listed = (await listCards(ctx.app)).find((card) => card.id === b.id);
    expect(listed!.dependsOn).toEqual([]);
  });
});
