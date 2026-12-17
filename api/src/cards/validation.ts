import { z } from 'zod';
import { CARD_STATUSES } from '../db/schema.js';

// Limites do modelo de dados (docs/plano.md). Espaços nas pontas não contam.
const title = z.string().trim().min(1).max(120);
const description = z.string().trim().max(5000);
const authorName = z.string().trim().min(1).max(40);
const status = z.enum(CARD_STATUSES);

export const CreateCardSchema = z.object({
  title,
  description: description.default(''),
  authorName,
  status: status.default('idea'),
});

export const UpdateCardSchema = z.object({
  title: title.optional(),
  description: description.optional(),
  authorName: authorName.optional(),
  status: status.optional(),
  removeImage: z.enum(['true', 'false']).optional(),
});

export const VoterIdSchema = z.uuid();
export const CardIdSchema = z.uuid();

export type CreateCardInput = z.infer<typeof CreateCardSchema>;
export type UpdateCardInput = z.infer<typeof UpdateCardSchema>;

/** Nomes dos campos inválidos, na ordem em que aparecem no schema e sem repetir. */
export function invalidFields(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => issue.path.join('.')))];
}
