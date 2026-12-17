import { describe, expect, it, vi } from 'vitest';
import { api, ApiError, toFormData, type CardFormValues } from '../src/api/client';
import { voterId } from '../src/lib/identity';
import { aCard, imageFileOf, jsonResponse } from './fixtures';

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const values: CardFormValues = {
  title: 'Espada',
  description: 'Brilha',
  authorName: 'Ana',
  status: 'idea',
  priority: 'medium',
  dependsOn: [],
  image: null,
  removeImage: false,
};

describe('api', () => {
  it('envia o X-Voter-Id do navegador e valida a lista recebida', async () => {
    const card = aCard();
    const fetchMock = stubFetch(jsonResponse([card]));

    const cards = await api.listCards();

    expect(cards).toEqual([card]);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('X-Voter-Id')).toBe(voterId());
  });

  it('recusa uma resposta fora do contrato', async () => {
    stubFetch(jsonResponse([{ id: 1 }]));

    await expect(api.listCards()).rejects.toMatchObject({ code: 'unexpected_response' });
  });

  it('transforma a resposta de erro em ApiError com os campos', async () => {
    stubFetch(jsonResponse({ error: 'invalid_input', fields: ['title'] }, 400));

    const error = await api.createCard(values).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'invalid_input', fields: ['title'] });
  });

  it('entende o 429 do nginx, que não tem corpo JSON', async () => {
    stubFetch(new Response('<html>429</html>', { status: 429 }));

    await expect(api.toggleVote(aCard().id)).rejects.toMatchObject({ status: 429 });
  });
});

describe('moveCard', () => {
  it('envia só o status, sem tocar nos outros campos nem na imagem', async () => {
    const card = aCard({ status: 'done' });
    const fetchMock = stubFetch(jsonResponse(card));

    await expect(api.moveCard(card.id, 'done')).resolves.toEqual(card);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cards/${card.id}`);
    expect(init.method).toBe('PATCH');
    expect([...(init.body as FormData).entries()]).toEqual([['status', 'done']]);
  });
});

describe('toFormData', () => {
  it('envia a prioridade e as dependências separadas por vírgula', () => {
    const form = toFormData({ ...values, priority: 'high', dependsOn: ['a-1', 'b-2'] });

    expect(form.get('priority')).toBe('high');
    expect(form.get('dependsOn')).toBe('a-1,b-2');
  });

  it('envia dependências vazias para limpar as atuais', () => {
    expect(toFormData(values).get('dependsOn')).toBe('');
  });

  it('envia a imagem nova e não manda removeImage junto', () => {
    const image = imageFileOf(10);

    const form = toFormData({ ...values, image, removeImage: true });

    expect(form.get('image')).toBeInstanceOf(File);
    expect(form.has('removeImage')).toBe(false);
  });

  it('pede a remoção da imagem quando não há imagem nova', () => {
    const form = toFormData({ ...values, removeImage: true });

    expect(form.get('removeImage')).toBe('true');
    expect(form.has('image')).toBe(false);
  });
});
