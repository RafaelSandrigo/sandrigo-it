import type { Card } from '../src/api/schemas';

let sequence = 0;

export function aCard(overrides: Partial<Card> = {}): Card {
  sequence += 1;
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    title: `Ideia ${sequence}`,
    description: '',
    authorName: 'Ana',
    status: 'idea',
    priority: 'medium',
    dependsOn: [],
    votesCount: 0,
    votedByMe: false,
    imageUrl: null,
    createdAt: `2026-12-17T10:00:${String(sequence % 60).padStart(2, '0')}.000Z`,
    updatedAt: '2026-12-17T10:00:00.000Z',
    ...overrides,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export function imageFileOf(size: number, type = 'image/png', name = 'mod.png'): File {
  return new File([new Uint8Array(size)], name, { type });
}
