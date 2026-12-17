import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { alias } from 'drizzle-orm/pg-core';
import { cardDependencies, cards, votes, type CardPriority, type CardStatus } from '../db/schema.js';
import type * as schema from '../db/schema.js';
import { DependencyCycleError, UnknownDependencyError } from './errors.js';

type Db = PostgresJsDatabase<typeof schema>;

export interface CardView {
  id: string;
  title: string;
  description: string;
  authorName: string;
  status: CardStatus;
  priority: CardPriority;
  /** Cards (não apagados) que precisam ser finalizados antes deste. */
  dependsOn: string[];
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
  priority: CardPriority;
  imageKey: string | null;
}

export type CardChanges = Partial<NewCard>;

export interface UpdateOptions {
  voterId?: string;
  /** Substitui todas as dependências; ausente mantém as atuais. */
  dependsOn?: string[];
}

export interface VoteResult {
  votesCount: number;
  votedByMe: boolean;
}

export interface CardRepository {
  list(voterId?: string): Promise<CardView[]>;
  /** Lança UnknownDependencyError se alguma dependência não existe. */
  create(card: NewCard, dependsOn?: string[]): Promise<CardView>;
  /**
   * Devolve o card atualizado e a chave da imagem anterior, ou null se o card não existe (ou foi apagado).
   * Lança UnknownDependencyError ou DependencyCycleError sem gravar nada.
   */
  update(
    id: string,
    changes: CardChanges,
    options?: UpdateOptions,
  ): Promise<{ card: CardView; previousImageKey: string | null } | null>;
  exists(id: string): Promise<boolean>;
  softDelete(id: string): Promise<boolean>;
  toggleVote(id: string, voterId: string): Promise<VoteResult | null>;
}

// Uma constante qualquer, só deste projeto: serializa as escritas de dependências (ver replaceDependencies).
const DEPENDENCIES_LOCK = 4_242_001;

const isActive = (id: string): SQL | undefined => and(eq(cards.id, id), isNull(cards.deletedAt));

const cardColumns = {
  id: cards.id,
  title: cards.title,
  description: cards.description,
  authorName: cards.authorName,
  status: cards.status,
  priority: cards.priority,
  votesCount: cards.votesCount,
  imageKey: cards.imageKey,
  createdAt: cards.createdAt,
  updatedAt: cards.updatedAt,
};

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Queryable = Db | Tx;

async function hasVote(tx: Tx, cardId: string, voterId: string): Promise<boolean> {
  const rows = await tx
    .select({ cardId: votes.cardId })
    .from(votes)
    .where(and(eq(votes.cardId, cardId), eq(votes.voterId, voterId)));
  return rows.length > 0;
}

/** Dependências ativas por card. Um card apagado some da lista de quem dependia dele. */
async function dependenciesOf(db: Queryable, cardIds?: string[]): Promise<Map<string, string[]>> {
  if (cardIds?.length === 0) {
    return new Map();
  }
  const dependency = alias(cards, 'dependency');
  const rows = await db
    .select({ cardId: cardDependencies.cardId, dependsOnId: cardDependencies.dependsOnId })
    .from(cardDependencies)
    .innerJoin(dependency, eq(dependency.id, cardDependencies.dependsOnId))
    .where(and(isNull(dependency.deletedAt), cardIds ? inArray(cardDependencies.cardId, cardIds) : undefined))
    .orderBy(asc(cardDependencies.createdAt), asc(cardDependencies.dependsOnId));
  const byCard = new Map<string, string[]>();
  for (const row of rows) {
    byCard.set(row.cardId, [...(byCard.get(row.cardId) ?? []), row.dependsOnId]);
  }
  return byCard;
}

async function assertDependenciesExist(tx: Tx, ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const found = await tx
    .select({ id: cards.id })
    .from(cards)
    .where(and(inArray(cards.id, ids), isNull(cards.deletedAt)));
  const foundIds = new Set(found.map((row) => row.id));
  const missing = ids.filter((id) => !foundIds.has(id));
  if (missing.length > 0) {
    throw new UnknownDependencyError(missing);
  }
}

/** Algum dos novos pré-requisitos já depende (direta ou indiretamente) de cardId? */
async function wouldCycle(tx: Tx, cardId: string, ids: string[]): Promise<boolean> {
  if (ids.includes(cardId)) {
    return true;
  }
  if (ids.length === 0) {
    return false;
  }
  // As arestas que saem de cardId serão substituídas, por isso não entram na busca.
  const rows = await tx.execute<{ found: number }>(sql`
    with recursive reachable(id) as (
      select ${cardDependencies.dependsOnId} from ${cardDependencies}
      where ${cardDependencies.cardId} in ${ids} and ${cardDependencies.cardId} <> ${cardId}
      union
      select d.depends_on_id from ${cardDependencies} d
      join reachable r on d.card_id = r.id
      where d.card_id <> ${cardId}
    )
    select 1 as found from reachable where id = ${cardId} limit 1
  `);
  return rows.length > 0;
}

async function replaceDependencies(tx: Tx, cardId: string, ids: string[]): Promise<void> {
  // Duas edições simultâneas podem, cada uma, ser válidas sozinhas e juntas fecharem um ciclo: uma de cada vez.
  await tx.execute(sql`select pg_advisory_xact_lock(${DEPENDENCIES_LOCK})`);
  await assertDependenciesExist(tx, ids);
  if (await wouldCycle(tx, cardId, ids)) {
    throw new DependencyCycleError(cardId);
  }
  await tx.delete(cardDependencies).where(eq(cardDependencies.cardId, cardId));
  if (ids.length > 0) {
    await tx.insert(cardDependencies).values(ids.map((dependsOnId) => ({ cardId, dependsOnId })));
  }
}

export function createCardRepository(db: Db): CardRepository {
  async function list(voterId?: string): Promise<CardView[]> {
    const order = [desc(cards.priority), desc(cards.votesCount), desc(cards.createdAt)];
    const rows = voterId
      ? await db
          .select({ ...cardColumns, votedByMe: sql<boolean>`${votes.voterId} is not null` })
          .from(cards)
          .leftJoin(votes, and(eq(votes.cardId, cards.id), eq(votes.voterId, voterId)))
          .where(isNull(cards.deletedAt))
          .orderBy(...order)
      : (await db.select(cardColumns).from(cards).where(isNull(cards.deletedAt)).orderBy(...order)).map((row) => ({
          ...row,
          votedByMe: false,
        }));
    const dependencies = await dependenciesOf(db);
    return rows.map((row) => ({ ...row, dependsOn: dependencies.get(row.id) ?? [] }));
  }

  async function create(card: NewCard, dependsOn: string[] = []): Promise<CardView> {
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(cards).values(card).returning(cardColumns);
      if (!row) {
        throw new Error('Card insert returned no row');
      }
      // Um card novo ainda não tem dependentes: não há como fechar ciclo, só conferir se os pré-requisitos existem.
      await replaceDependencies(tx, row.id, dependsOn);
      return { ...row, dependsOn, votedByMe: false };
    });
  }

  async function update(id: string, changes: CardChanges, options: UpdateOptions = {}) {
    return db.transaction(async (tx) => {
      const [current] = await tx.select({ imageKey: cards.imageKey }).from(cards).where(isActive(id)).for('update');
      if (!current) {
        return null;
      }
      if (options.dependsOn) {
        await replaceDependencies(tx, id, options.dependsOn);
      }
      const [row] = await tx
        .update(cards)
        .set({ ...changes, updatedAt: sql`now()` })
        .where(eq(cards.id, id))
        .returning(cardColumns);
      if (!row) {
        return null;
      }
      const votedByMe = options.voterId ? await hasVote(tx, id, options.voterId) : false;
      const dependencies = await dependenciesOf(tx, [id]);
      return {
        card: { ...row, dependsOn: dependencies.get(id) ?? [], votedByMe },
        previousImageKey: current.imageKey,
      };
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
