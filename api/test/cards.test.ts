import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { type CardJson, cardForm, createCard, fileNameOf, imageFile, listCards, pngImage, vote, newVoterId } from './support/fixtures.js';
import { useTestApp } from './support/test-app.js';

const ctx = useTestApp();

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

async function post(form: FormData): Promise<Response> {
  return ctx.app.request('/api/cards', { method: 'POST', body: form });
}

async function patch(id: string, form: FormData): Promise<Response> {
  return ctx.app.request(`/api/cards/${id}`, { method: 'PATCH', body: form });
}

async function remove(id: string): Promise<Response> {
  return ctx.app.request(`/api/cards/${id}`, { method: 'DELETE' });
}

describe('POST /api/cards', () => {
  it('cria um card com os valores padrão', async () => {
    const response = await post(cardForm({ title: '  Espada de cristal  ', authorName: ' Ana ' }));

    expect(response.status).toBe(201);
    const card = (await response.json()) as CardJson;
    expect(card).toMatchObject({
      title: 'Espada de cristal',
      description: '',
      authorName: 'Ana',
      status: 'idea',
      votesCount: 0,
      votedByMe: false,
      imageUrl: null,
    });
    expect(card.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('aceita descrição e status', async () => {
    const card = await createCard(ctx.app, { description: 'Dropa do Plantera', status: 'in_progress' });

    expect(card.description).toBe('Dropa do Plantera');
    expect(card.status).toBe('in_progress');
  });

  it.each([
    ['título vazio', { title: '   ', authorName: 'Ana' }, 'title'],
    ['título com mais de 120 caracteres', { title: 'x'.repeat(121), authorName: 'Ana' }, 'title'],
    ['sem autor', { title: 'Espada' }, 'authorName'],
    ['autor com mais de 40 caracteres', { title: 'Espada', authorName: 'a'.repeat(41) }, 'authorName'],
    ['descrição com mais de 5000 caracteres', { title: 'Espada', authorName: 'Ana', description: 'd'.repeat(5001) }, 'description'],
    ['status desconhecido', { title: 'Espada', authorName: 'Ana', status: 'archived' }, 'status'],
  ])('recusa %s com 400', async (_case, fields, field) => {
    const response = await post(cardForm(fields));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: [field] });
  });

  it('recusa um arquivo no lugar de um campo de texto', async () => {
    const response = await post(cardForm({ title: imageFile(await pngImage()), authorName: 'Ana' }));

    expect(response.status).toBe(400);
  });
});

describe('imagem do card (docs/adr/0002)', () => {
  it('grava a imagem como WebP com nome aleatório', async () => {
    const card = await createCard(ctx.app, { image: imageFile(await pngImage()) });

    expect(card.imageUrl).toMatch(/^\/uploads\/[0-9a-f]{32}\.webp$/);
    expect(await ctx.listUploads()).toEqual([fileNameOf(card.imageUrl)]);
    const stored = await readFile(join(ctx.uploadsDir, fileNameOf(card.imageUrl)));
    expect((await sharp(stored).metadata()).format).toBe('webp');
  });

  it('reduz a imagem para no máximo 1600 px no maior lado, mantendo a proporção', async () => {
    const card = await createCard(ctx.app, { image: imageFile(await pngImage(3200, 1000)) });

    const stored = await readFile(join(ctx.uploadsDir, fileNameOf(card.imageUrl)));
    const { width, height } = await sharp(stored).metadata();
    expect([width, height]).toEqual([1600, 500]);
  });

  it('recusa um arquivo que não é imagem com 422 e não grava nada', async () => {
    const fake = imageFile(new TextEncoder().encode('não sou um png'), 'fake.png');

    const response = await post(cardForm({ title: 'Espada', authorName: 'Ana', image: fake }));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: 'invalid_image' });
    expect(await ctx.listUploads()).toEqual([]);
    expect(await listCards(ctx.app)).toEqual([]);
  });

  it('recusa SVG com 422', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>';
    const file = imageFile(new TextEncoder().encode(svg), 'mod.svg', 'image/svg+xml');

    const response = await post(cardForm({ title: 'Espada', authorName: 'Ana', image: file }));

    expect(response.status).toBe(422);
  });

  it('recusa imagem com mais de 8 MB com 413', async () => {
    const big = imageFile(new Uint8Array(8 * 1024 * 1024 + 1));

    const response = await post(cardForm({ title: 'Espada', authorName: 'Ana', image: big }));

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'image_too_large' });
  });

  it('ignora o campo de imagem vazio (formulário sem arquivo escolhido)', async () => {
    const empty = new File([], '', { type: 'application/octet-stream' });

    const card = await createCard(ctx.app, { image: empty });

    expect(card.imageUrl).toBeNull();
  });
});

describe('GET /api/cards', () => {
  it('lista vazia quando não há cards', async () => {
    const response = await ctx.app.request('/api/cards');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([]);
  });

  it('ordena por votos e, no empate, do mais novo para o mais antigo', async () => {
    await createCard(ctx.app, { title: 'Antigo' });
    await createCard(ctx.app, { title: 'Novo' });
    const popular = await createCard(ctx.app, { title: 'Popular' });
    await vote(ctx.app, popular.id, newVoterId());

    const titles = (await listCards(ctx.app)).map((card) => card.title);

    expect(titles).toEqual(['Popular', 'Novo', 'Antigo']);
  });
});

describe('PATCH /api/cards/:id', () => {
  it('altera só os campos enviados e atualiza o updatedAt', async () => {
    const card = await createCard(ctx.app, { description: 'Original' });

    const response = await patch(card.id, cardForm({ title: 'Espada lendária', status: 'done' }));

    expect(response.status).toBe(200);
    const updated = (await response.json()) as CardJson;
    expect(updated).toMatchObject({ title: 'Espada lendária', status: 'done', description: 'Original', authorName: 'Ana' });
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(new Date(card.updatedAt).getTime());
  });

  it('recusa um PATCH sem nenhuma alteração com 400', async () => {
    const card = await createCard(ctx.app);

    const response = await patch(card.id, new FormData());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: [] });
  });

  it('recusa valores inválidos com 400', async () => {
    const card = await createCard(ctx.app);

    const response = await patch(card.id, cardForm({ title: '', status: 'archived' }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid_input', fields: ['title', 'status'] });
  });

  it('troca a imagem e apaga o arquivo antigo', async () => {
    const card = await createCard(ctx.app, { image: imageFile(await pngImage()) });

    const response = await patch(card.id, cardForm({ image: imageFile(await pngImage(32, 32)) }));

    const updated = (await response.json()) as CardJson;
    expect(updated.imageUrl).not.toBe(card.imageUrl);
    expect(await ctx.listUploads()).toEqual([fileNameOf(updated.imageUrl)]);
  });

  it('remove a imagem com removeImage=true', async () => {
    const card = await createCard(ctx.app, { image: imageFile(await pngImage()) });

    const response = await patch(card.id, cardForm({ removeImage: 'true' }));

    expect(((await response.json()) as CardJson).imageUrl).toBeNull();
    expect(await ctx.listUploads()).toEqual([]);
  });

  it('recusa imagem nova e removeImage juntos', async () => {
    const card = await createCard(ctx.app);

    const response = await patch(card.id, cardForm({ removeImage: 'true', image: imageFile(await pngImage()) }));

    expect(response.status).toBe(400);
    expect(await ctx.listUploads()).toEqual([]);
  });

  it('responde 404 para card inexistente ou id malformado', async () => {
    expect((await patch(UNKNOWN_ID, cardForm({ title: 'X' }))).status).toBe(404);
    expect((await patch('nao-e-uuid', cardForm({ title: 'X' }))).status).toBe(404);
  });

  it('não grava a imagem nova quando o card não existe', async () => {
    await patch(UNKNOWN_ID, cardForm({ image: imageFile(await pngImage()) }));

    expect(await ctx.listUploads()).toEqual([]);
  });
});

describe('DELETE /api/cards/:id (exclusão lógica)', () => {
  it('tira o card da lista e mantém a linha no banco com deleted_at', async () => {
    const card = await createCard(ctx.app);

    const response = await remove(card.id);

    expect(response.status).toBe(204);
    expect(await listCards(ctx.app)).toEqual([]);
    const rows = await ctx.database.sql`select deleted_at is not null as deleted from cards where id = ${card.id}`;
    expect(rows).toEqual([{ deleted: true }]);
  });

  it('mantém a imagem, para o card poder ser restaurado', async () => {
    const card = await createCard(ctx.app, { image: imageFile(await pngImage()) });

    await remove(card.id);

    await expect(access(join(ctx.uploadsDir, fileNameOf(card.imageUrl)))).resolves.toBeUndefined();
  });

  it('card apagado não pode ser editado nem apagado de novo', async () => {
    const card = await createCard(ctx.app);
    await remove(card.id);

    expect((await patch(card.id, cardForm({ title: 'X' }))).status).toBe(404);
    expect((await remove(card.id)).status).toBe(404);
  });

  it('responde 404 para card inexistente', async () => {
    expect((await remove(UNKNOWN_ID)).status).toBe(404);
  });
});
