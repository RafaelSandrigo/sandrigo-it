// Tabelas do domínio (docs/plano.md#modelo-de-dados). As migrations saem daqui com `make db-generate`.
import { sql } from 'drizzle-orm';
import { check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const CARD_STATUSES = ['idea', 'in_progress', 'done'] as const;

export const cardStatus = pgEnum('card_status', CARD_STATUSES);

// Da menor para a maior: a ordem do enum no Postgres é a da declaração, então "desc" põe Alta no topo.
export const CARD_PRIORITIES = ['low', 'medium', 'high'] as const;

export const cardPriority = pgEnum('card_priority', CARD_PRIORITIES);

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
    priority: cardPriority('priority').notNull().default('medium'),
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
    index('cards_listing_idx')
      .on(table.priority.desc(), table.votesCount.desc(), table.createdAt.desc())
      .where(sql`${table.deletedAt} is null`),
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

// "card_id depende de depends_on_id": o card de depends_on_id precisa ser finalizado antes.
// Ciclos são recusados pela aplicação (docs/plano.md#dependências), não por constraint.
export const cardDependencies = pgTable(
  'card_dependencies',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    dependsOnId: uuid('depends_on_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.cardId, table.dependsOnId] }),
    index('card_dependencies_depends_on_idx').on(table.dependsOnId),
    check('card_dependencies_not_self', sql`${table.cardId} <> ${table.dependsOnId}`),
  ],
);

export type CardRow = typeof cards.$inferSelect;
export type CardStatus = (typeof CARD_STATUSES)[number];
export type CardPriority = (typeof CARD_PRIORITIES)[number];
