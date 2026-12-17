import { randomUUID } from 'node:crypto';
import type { Hono } from 'hono';
import sharp from 'sharp';

export async function pngImage(width = 64, height = 64): Promise<Uint8Array<ArrayBuffer>> {
  return sharp({ create: { width, height, channels: 3, background: '#3a7d44' } }).png().toBuffer();
}

export function imageFile(bytes: Uint8Array<ArrayBuffer>, name = 'mod.png', type = 'image/png'): File {
  return new File([bytes], name, { type });
}

export function cardForm(fields: Record<string, string | File>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.set(name, value);
  }
  return form;
}

export interface CardJson {
  id: string;
  title: string;
  description: string;
  authorName: string;
  status: string;
  priority: string;
  dependsOn: string[];
  votesCount: number;
  votedByMe: boolean;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function createCard(app: Hono, fields: Record<string, string | File> = {}): Promise<CardJson> {
  const response = await app.request('/api/cards', {
    method: 'POST',
    body: cardForm({ title: 'Espada de cristal', authorName: 'Ana', ...fields }),
  });
  if (response.status !== 201) {
    throw new Error(`createCard: expected 201, got ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as CardJson;
}

export function newVoterId(): string {
  return randomUUID();
}

export async function vote(app: Hono, cardId: string, voterId: string): Promise<Response> {
  return app.request(`/api/cards/${cardId}/vote`, { method: 'POST', headers: { 'X-Voter-Id': voterId } });
}

export async function listCards(app: Hono, voterId?: string): Promise<CardJson[]> {
  const headers: Record<string, string> = voterId ? { 'X-Voter-Id': voterId } : {};
  const response = await app.request('/api/cards', { headers });
  return (await response.json()) as CardJson[];
}

export function fileNameOf(imageUrl: string | null): string {
  if (!imageUrl) {
    throw new Error('fileNameOf: expected an image URL, got null');
  }
  return imageUrl.replace('/uploads/', '');
}
