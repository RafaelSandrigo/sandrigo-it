import type { CardView } from './repository.js';

export interface CardJson {
  id: string;
  title: string;
  description: string;
  authorName: string;
  status: CardView['status'];
  priority: CardView['priority'];
  dependsOn: string[];
  votesCount: number;
  votedByMe: boolean;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export function presentCard(card: CardView): CardJson {
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    authorName: card.authorName,
    status: card.status,
    priority: card.priority,
    dependsOn: card.dependsOn,
    votesCount: card.votesCount,
    votedByMe: card.votedByMe,
    // O nginx serve /uploads direto do volume (docs/adr/0002).
    imageUrl: card.imageKey ? `/uploads/${card.imageKey}.webp` : null,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}
