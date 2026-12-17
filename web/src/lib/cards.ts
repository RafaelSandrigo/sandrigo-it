import { ApiError } from '../api/client';
import { CARD_PRIORITIES, CARD_STATUSES, type Card, type CardPriority, type CardStatus } from '../api/schemas';

export const STATUS_LABELS: Record<CardStatus, string> = {
  idea: 'Ideia',
  in_progress: 'Em desenvolvimento',
  done: 'Feito',
};

export const PRIORITY_LABELS: Record<CardPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
};

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const priorityRank = (card: Card): number => CARD_PRIORITIES.indexOf(card.priority);

/** Cards por coluna, na mesma ordem da API: maior prioridade, depois mais votados e, no empate, os mais novos. */
export function groupByStatus(cards: Card[]): Record<CardStatus, Card[]> {
  const byPriorityVotesNewest = (a: Card, b: Card) =>
    priorityRank(b) - priorityRank(a) || b.votesCount - a.votesCount || b.createdAt.localeCompare(a.createdAt);
  const groups = Object.fromEntries(CARD_STATUSES.map((status) => [status, [] as Card[]])) as Record<CardStatus, Card[]>;
  for (const card of [...cards].sort(byPriorityVotesNewest)) {
    groups[card.status].push(card);
  }
  return groups;
}

/** Dependências que ainda não estão em Feito. Ids sem card na lista (apagados) não contam. */
export function pendingDependencies(dependsOn: string[], cards: Card[]): Card[] {
  return dependsOn
    .map((id) => cards.find((card) => card.id === id))
    .filter((card): card is Card => card !== undefined && card.status !== 'done');
}

const quoted = (cards: Card[]): string => cards.map((card) => `"${card.title}"`).join(', ');

/** Aviso (não bloqueia) ao começar ou finalizar um card cujas dependências não terminaram. */
export function dependencyWarning(title: string, dependsOn: string[], status: CardStatus, cards: Card[]): string | null {
  const pending = status === 'idea' ? [] : pendingDependencies(dependsOn, cards);
  if (pending.length === 0) {
    return null;
  }
  const verb = pending.length === 1 ? 'que ainda não foi finalizado' : 'que ainda não foram finalizados';
  return `Atenção: "${title}" depende de ${quoted(pending)}, ${verb}.`;
}

/** Inclinação do post-it (0 a 4), estável por card: o mural não "pula" a cada recarga. */
export function tiltOf(id: string): number {
  let hash = 0;
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash % 5;
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Título',
  description: 'Descrição',
  authorName: 'Seu nome',
  status: 'Status',
  priority: 'Prioridade',
  dependsOn: 'Depende de',
  image: 'Imagem',
  removeImage: 'Imagem',
};

/** Mensagem em pt-BR para um erro da API ou de rede. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.';
  }
  switch (error.code) {
    case 'invalid_input': {
      const labels = [...new Set(error.fields.map((field) => FIELD_LABELS[field] ?? field))];
      return labels.length ? `Confira: ${labels.join(', ')}.` : 'Nada foi alterado.';
    }
    case 'image_too_large':
    case 'payload_too_large':
      return 'A imagem passa de 8 MB.';
    case 'invalid_image':
      return 'O arquivo não é uma imagem aceita (JPEG, PNG, WebP, GIF ou AVIF).';
    case 'dependency_cycle':
      return 'Essa dependência fecharia um ciclo: um dos cards escolhidos já depende deste.';
    case 'not_found':
      return 'Este card não existe mais. Alguém pode tê-lo excluído.';
  }
  if (error.status === 429) {
    return 'Muitas ações seguidas. Espere um minuto e tente de novo.';
  }
  return 'Algo deu errado no servidor. Tente de novo.';
}

/** Valida o arquivo antes do upload, para não esperar o envio de 8 MB para descobrir o erro. */
export function imageProblem(file: File): string | null {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return 'O arquivo não é uma imagem aceita (JPEG, PNG, WebP, GIF ou AVIF).';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'A imagem passa de 8 MB.';
  }
  return null;
}

/** Tipo próprio no DataTransfer: a coluna só aceita cards, não arquivos ou textos arrastados de fora. */
export const CARD_DRAG_TYPE = 'application/x-modboard-card';
