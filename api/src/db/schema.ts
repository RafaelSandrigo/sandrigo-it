// Tabelas do domínio (docs/plano.md#modelo-de-dados). As migrations saem daqui com `make db-generate`.
import { sql } from 'drizzle-orm';
import { check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const CARD_STATUSES = ['idea', 'in_progress', 'done'] as const;

export const cardStatus = pgEnum('card_status', CARD_STATUSES);

export const cards = pgTable(
  'cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull().default(''),
    // 32 caracteres hexadecimais; o arquivo é <image_key>.webp (docs/adr/0002).
    imageKey: varchar('image_key', { length: 32 }),
    authorName: varchar('author_name', { length: 40 }).notNull(),
    status: cardStatus('status').notNull().default('idea'),
    // Desnormalizado: atualizado na mesma transação do voto, para listar sem agregar a tabela votes.
    votesCount: integer('votes_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    // Exclusão lógica: qualquer um apaga, então um card apagado sem querer precisa ser recuperável.
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('cards_description_length', sql`char_length(${table.description}) <= 5000`),
    check('cards_votes_count_non_negative', sql`${table.votesCount} >= 0`),
    index('cards_listing_idx').on(table.votesCount.desc(), table.createdAt.desc()).where(sql`${table.deletedAt} is null`),
  ],
);

export const votes = pgTable(
  'votes',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    // Gerado pelo navegador e guardado no localStorage: um voto por navegador e card.
    voterId: uuid('voter_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.cardId, table.voterId] }), index('votes_voter_idx').on(table.voterId)],
);

export type CardRow = typeof cards.$inferSelect;
export type CardStatus = (typeof CARD_STATUSES)[number];
