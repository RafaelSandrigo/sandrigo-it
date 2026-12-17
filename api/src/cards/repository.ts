import { and, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { cards, votes, type CardStatus } from '../db/schema.js';
import type * as schema from '../db/schema.js';

type Db = PostgresJsDatabase<typeof schema>;

export interface CardView {
  id: string;
  title: string;
  description: string;
  authorName: string;
  status: CardStatus;
  votesCount: number;
  imageKey: string | null;
  votedByMe: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewCard {
  title: string;
  description: string;
  authorName: string;
  status: CardStatus;
  imageKey: string | null;
}

export type CardChanges = Partial<NewCard>;

export interface VoteResult {
  votesCount: number;
  votedByMe: boolean;
}

export interface CardRepository {
  list(voterId?: string): Promise<CardView[]>;
  create(card: NewCard): Promise<CardView>;
  /** Devolve o card atualizado e a chave da imagem anterior, ou null se o card não existe (ou foi apagado). */
  update(
    id: string,
    changes: CardChanges,
    voterId?: string,
  ): Promise<{ card: CardView; previousImageKey: string | null } | null>;
  exists(id: string): Promise<boolean>;
  softDelete(id: string): Promise<boolean>;
  toggleVote(id: string, voterId: string): Promise<VoteResult | null>;
}

const isActive = (id: string): SQL | undefined => and(eq(cards.id, id), isNull(cards.deletedAt));

const cardColumns = {
  id: cards.id,
  title: cards.title,
  description: cards.description,
  authorName: cards.authorName,
  status: cards.status,
  votesCount: cards.votesCount,
  imageKey: cards.imageKey,
  createdAt: cards.createdAt,
  updatedAt: cards.updatedAt,
};

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

async function hasVote(tx: Tx, cardId: string, voterId: string): Promise<boolean> {
  const rows = await tx
    .select({ cardId: votes.cardId })
    .from(votes)
    .where(and(eq(votes.cardId, cardId), eq(votes.voterId, voterId)));
  return rows.length > 0;
}

export function createCardRepository(db: Db): CardRepository {
  async function list(voterId?: string): Promise<CardView[]> {
    const order = [desc(cards.votesCount), desc(cards.createdAt)];
    if (!voterId) {
      const rows = await db.select(cardColumns).from(cards).where(isNull(cards.deletedAt)).orderBy(...order);
      return rows.map((row) => ({ ...row, votedByMe: false }));
    }
    return db
      .select({ ...cardColumns, votedByMe: sql<boolean>`${votes.voterId} is not null` })
      .from(cards)
      .leftJoin(votes, and(eq(votes.cardId, cards.id), eq(votes.voterId, voterId)))
      .where(isNull(cards.deletedAt))
      .orderBy(...order);
  }

  async function create(card: NewCard): Promise<CardView> {
    const [row] = await db.insert(cards).values(card).returning(cardColumns);
    if (!row) {
      throw new Error('Card insert returned no row');
    }
    return { ...row, votedByMe: false };
  }

  async function update(id: string, changes: CardChanges, voterId?: string) {
    return db.transaction(async (tx) => {
      const [current] = await tx.select({ imageKey: cards.imageKey }).from(cards).where(isActive(id)).for('update');
      if (!current) {
        return null;
      }
      const [row] = await tx
        .update(cards)
        .set({ ...changes, updatedAt: sql`now()` })
        .where(eq(cards.id, id))
        .returning(cardColumns);
      if (!row) {
        return null;
      }
      const votedByMe = voterId ? await hasVote(tx, id, voterId) : false;
      return { card: { ...row, votedByMe }, previousImageKey: current.imageKey };
    });
  }

  async function exists(id: string): Promise<boolean> {
    const rows = await db.select({ id: cards.id }).from(cards).where(isActive(id));
    return rows.length > 0;
  }

  async function softDelete(id: string): Promise<boolean> {
    const rows = await db.update(cards).set({ deletedAt: sql`now()` }).where(isActive(id)).returning({ id: cards.id });
    return rows.length > 0;
  }

  async function toggleVote(id: string, voterId: string): Promise<VoteResult | null> {
    return db.transaction(async (tx) => {
      // Trava a linha do card: votos simultâneos no mesmo card entram um de cada vez.
      const [card] = await tx.select({ id: cards.id }).from(cards).where(isActive(id)).for('update');
      if (!card) {
        return null;
      }
      const inserted = await tx.insert(votes).values({ cardId: id, voterId }).onConflictDoNothing().returning();
      const votedByMe = inserted.length > 0;
      if (!votedByMe) {
        await tx.delete(votes).where(and(eq(votes.cardId, id), eq(votes.voterId, voterId)));
      }
      const delta = votedByMe ? 1 : -1;
      const [row] = await tx
        .update(cards)
        .set({ votesCount: sql`${cards.votesCount} + ${delta}` })
        .where(eq(cards.id, id))
        .returning({ votesCount: cards.votesCount });
      return { votesCount: row?.votesCount ?? 0, votedByMe };
    });
  }

  return { list, create, update, exists, softDelete, toggleVote };
}
