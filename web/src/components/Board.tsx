import { useState, type DragEvent } from 'react';
import { CARD_STATUSES, type Card, type CardStatus } from '../api/schemas';
import { CARD_DRAG_TYPE, groupByStatus, pendingDependencies, STATUS_LABELS } from '../lib/cards';
import { PostIt } from './PostIt';

interface BoardProps {
  cards: Card[];
  votingId: string | null;
  onOpen: (card: Card) => void;
  onVote: (card: Card) => void;
  onMove: (card: Card, status: CardStatus) => void;
}

const carriesCard = (event: DragEvent): boolean => event.dataTransfer.types.includes(CARD_DRAG_TYPE);

export function Board({ cards, votingId, onOpen, onVote, onMove }: BoardProps) {
  const groups = groupByStatus(cards);
  const [target, setTarget] = useState<CardStatus | null>(null);

  function allowDrop(event: DragEvent, status: CardStatus) {
    if (!carriesCard(event)) {
      return;
    }
    // Sem preventDefault o navegador não permite soltar ali.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setTarget(status);
  }

  function leave(event: DragEvent<HTMLElement>) {
    // dragleave também dispara ao passar sobre os cards da própria coluna.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setTarget(null);
    }
  }

  function drop(event: DragEvent, status: CardStatus) {
    setTarget(null);
    if (!carriesCard(event)) {
      return;
    }
    event.preventDefault();
    const card = cards.find((candidate) => candidate.id === event.dataTransfer.getData(CARD_DRAG_TYPE));
    if (card && card.status !== status) {
      onMove(card, status);
    }
  }

  return (
    <div className="board">
      {CARD_STATUSES.map((status) => (
        <section
          key={status}
          className={`column column--${status}${target === status ? ' column--drop-target' : ''}`}
          aria-label={STATUS_LABELS[status]}
          onDragEnter={(event) => allowDrop(event, status)}
          onDragOver={(event) => allowDrop(event, status)}
          onDragLeave={leave}
          onDrop={(event) => drop(event, status)}
        >
          <h2 className="column__title">
            {STATUS_LABELS[status]}
            <span className="column__count" aria-label={`${groups[status].length} ideias`}>
              {groups[status].length}
            </span>
          </h2>
          {groups[status].length === 0 ? (
            <p className="column__empty">Nenhuma ideia aqui ainda.</p>
          ) : (
            <div className="column__cards">
              {groups[status].map((card) => (
                <PostIt
                  key={card.id}
                  card={card}
                  blockers={pendingDependencies(card.dependsOn, cards)}
                  voting={votingId === card.id}
                  onOpen={onOpen}
                  onVote={onVote}
                  onMove={onMove}
                />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
