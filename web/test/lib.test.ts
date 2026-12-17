import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/api/client';
import { errorMessage, groupByStatus, imageProblem, tiltOf } from '../src/lib/cards';
import { rememberAuthor, rememberedAuthor, voterId } from '../src/lib/identity';
import { aCard, imageFileOf } from './fixtures';

describe('voterId', () => {
  it('gera um UUID na primeira vez e devolve o mesmo depois', () => {
    const first = voterId();

    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(voterId()).toBe(first);
  });

  it('troca um valor adulterado no localStorage por um UUID novo', () => {
    localStorage.setItem('modboard.voterId', 'qualquer-coisa');

    expect(voterId()).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('autor lembrado', () => {
  it('guarda o último nome usado, sem espaços nas pontas', () => {
    expect(rememberedAuthor()).toBe('');

    rememberAuthor('  Bia ');

    expect(rememberedAuthor()).toBe('Bia');
  });
});

describe('groupByStatus', () => {
  it('separa por coluna, mais votados primeiro e, no empate, os mais novos', () => {
    const old = aCard({ title: 'Antiga', createdAt: '2026-12-01T00:00:00.000Z' });
    const recent = aCard({ title: 'Recente', createdAt: '2026-12-10T00:00:00.000Z' });
    const popular = aCard({ title: 'Popular', votesCount: 3, createdAt: '2026-11-01T00:00:00.000Z' });
    const done = aCard({ title: 'Pronta', status: 'done' });

    const groups = groupByStatus([old, done, recent, popular]);

    expect(groups.idea.map((card) => card.title)).toEqual(['Popular', 'Recente', 'Antiga']);
    expect(groups.in_progress).toEqual([]);
    expect(groups.done.map((card) => card.title)).toEqual(['Pronta']);
  });
});

describe('tiltOf', () => {
  it('é estável para o mesmo id e fica entre 0 e 4', () => {
    const id = aCard().id;

    expect(tiltOf(id)).toBe(tiltOf(id));
    expect(tiltOf(id)).toBeGreaterThanOrEqual(0);
    expect(tiltOf(id)).toBeLessThanOrEqual(4);
  });
});

describe('errorMessage', () => {
  it.each([
    [new ApiError(400, 'invalid_input', ['title', 'authorName']), 'Confira: Título, Seu nome.'],
    [new ApiError(413, 'image_too_large'), 'A imagem passa de 8 MB.'],
    [new ApiError(422, 'invalid_image'), 'O arquivo não é uma imagem aceita (JPEG, PNG, WebP, GIF ou AVIF).'],
    [new ApiError(404, 'not_found'), 'Este card não existe mais. Alguém pode tê-lo excluído.'],
    [new ApiError(429, 'unexpected_response'), 'Muitas ações seguidas. Espere um minuto e tente de novo.'],
    [new TypeError('Failed to fetch'), 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.'],
  ])('traduz %s', (error, message) => {
    expect(errorMessage(error)).toBe(message);
  });
});

describe('imageProblem', () => {
  it('aceita uma imagem de até 8 MB', () => {
    expect(imageProblem(imageFileOf(8 * 1024 * 1024))).toBeNull();
  });

  it('recusa acima de 8 MB, SVG e arquivos que não são imagem', () => {
    expect(imageProblem(imageFileOf(8 * 1024 * 1024 + 1))).toBe('A imagem passa de 8 MB.');
    expect(imageProblem(imageFileOf(10, 'image/svg+xml'))).not.toBeNull();
    expect(imageProblem(imageFileOf(10, 'application/pdf'))).not.toBeNull();
  });
});
