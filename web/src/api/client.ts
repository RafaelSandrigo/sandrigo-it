import type { z } from 'zod';
import { voterId } from '../lib/identity';
import { CardListSchema, CardSchema, ErrorBodySchema, VoteResultSchema, type Card, type CardPriority, type CardStatus, type VoteResult } from './schemas';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: string[] = [],
  ) {
    super(`API request failed with ${status} (${code})`);
    this.name = 'ApiError';
  }
}

export interface CardFormValues {
  title: string;
  description: string;
  authorName: string;
  status: CardStatus;
  priority: CardPriority;
  /** Ids dos cards que precisam ser finalizados antes deste. */
  dependsOn: string[];
  image: File | null;
  removeImage: boolean;
}

async function errorFrom(response: Response): Promise<ApiError> {
  // O 429 vem do nginx, sem corpo JSON.
  const body = ErrorBodySchema.safeParse(await response.json().catch(() => null));
  return body.success
    ? new ApiError(response.status, body.data.error, body.data.fields)
    : new ApiError(response.status, 'unexpected_response');
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Voter-Id', voterId());
  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    throw await errorFrom(response);
  }
  return response;
}

async function request<T extends z.ZodType>(path: string, init: RequestInit, schema: T): Promise<z.infer<T>> {
  const response = await send(path, init);
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError(response.status, 'unexpected_response');
  }
  return parsed.data;
}

export function toFormData(values: CardFormValues): FormData {
  const form = new FormData();
  form.set('title', values.title);
  form.set('description', values.description);
  form.set('authorName', values.authorName);
  form.set('status', values.status);
  form.set('priority', values.priority);
  // Sempre enviado: vazio limpa as dependências que o card tinha (docs/plano.md#detalhes-do-contrato).
  form.set('dependsOn', values.dependsOn.join(','));
  if (values.image) {
    form.set('image', values.image);
  } else if (values.removeImage) {
    form.set('removeImage', 'true');
  }
  return form;
}

export const api = {
  listCards: (): Promise<Card[]> => request('/api/cards', {}, CardListSchema),

  createCard: (values: CardFormValues): Promise<Card> =>
    request('/api/cards', { method: 'POST', body: toFormData({ ...values, removeImage: false }) }, CardSchema),

  updateCard: (id: string, values: CardFormValues): Promise<Card> =>
    request(`/api/cards/${id}`, { method: 'PATCH', body: toFormData(values) }, CardSchema),

  // Só o status: arrastar não pode reenviar campos que outra pessoa tenha editado nesse meio-tempo.
  moveCard: (id: string, status: CardStatus): Promise<Card> => {
    const form = new FormData();
    form.set('status', status);
    return request(`/api/cards/${id}`, { method: 'PATCH', body: form }, CardSchema);
  },

  deleteCard: async (id: string): Promise<void> => {
    await send(`/api/cards/${id}`, { method: 'DELETE' });
  },

  toggleVote: (id: string): Promise<VoteResult> => request(`/api/cards/${id}/vote`, { method: 'POST' }, VoteResultSchema),
};
