import { z } from 'zod';

// Contrato da API (docs/plano.md#api). Toda resposta passa por estes schemas antes de chegar à tela.

export const CARD_STATUSES = ['idea', 'in_progress', 'done'] as const;
export const CARD_PRIORITIES = ['low', 'medium', 'high'] as const;

export const CardSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  authorName: z.string(),
  status: z.enum(CARD_STATUSES),
  priority: z.enum(CARD_PRIORITIES),
  dependsOn: z.array(z.string()),
  votesCount: z.number().int(),
  votedByMe: z.boolean(),
  imageUrl: z.string().regex(/^\/uploads\/[0-9a-f]{32}\.webp$/).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const CardListSchema = z.array(CardSchema);

export const VoteResultSchema = z.object({
  votesCount: z.number().int(),
  votedByMe: z.boolean(),
});

export const ErrorBodySchema = z.object({
  error: z.string(),
  fields: z.array(z.string()).optional(),
});

export type Card = z.infer<typeof CardSchema>;
export type CardStatus = Card['status'];
export type CardPriority = Card['priority'];
export type VoteResult = z.infer<typeof VoteResultSchema>;
