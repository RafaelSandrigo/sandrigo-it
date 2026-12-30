import { useState, type DragEvent } from 'react';
import { CARD_STATUSES, type Card, type CardStatus } from '../api/schemas';
import { CARD_DRAG_TYPE, PRIORITY_LABELS, STATUS_LABELS, tiltOf } from '../lib/cards';

interface PostItProps {
  card: Card;
  /** Dependências ainda não finalizadas. */
  blockers: Card[];
  voting: boolean;
  onOpen: (card: Card) => void;
  onVote: (card: Card) => void;
  onMove: (card: Card, status: CardStatus) => void;
}

function startDrag(event: DragEvent<HTMLElement>, card: Card) {
  event.dataTransfer.setData(CARD_DRAG_TYPE, card.id);
  event.dataTransfer.effectAllowed = 'move';
}

export function PostIt({ card, blockers, voting, onOpen, onVote, onMove }: PostItProps) {
  const [dragging, setDragging] = useState(false);
  return (
    <article
      className={`postit postit--${card.status} postit--tilt-${tiltOf(card.id)}${dragging ? ' postit--dragging' : ''}`}
      draggable
      onDragStart={(event) => (startDrag(event, card), setDragging(true))}
      onDragEnd={() => setDragging(false)}
    >
      <button type="button" className="postit__open" aria-label={`Abrir ${card.title}`} onClick={() => onOpen(card)}>
        {card.imageUrl && <img className="postit__image" src={card.imageUrl} alt="" loading="lazy" draggable={false} />}
        <span className={`priority priority--${card.priority}`}>{PRIORITY_LABELS[card.priority]}</span>
        <h3 className="postit__title">{card.title}</h3>
        {card.description && <p className="postit__description">{card.description}</p>}
        {blockers.length > 0 && (
          <p className="postit__blocked">
            <span aria-hidden="true">⛓ </span>Depende de: {blockers.map((blocker) => blocker.title).join(', ')}
          </p>
        )}
      </button>
      <footer className="postit__footer">
        <span className="postit__author">por {card.authorName}</span>
        {/* Arrastar não funciona no toque: em telas sem mouse o CSS mostra este seletor (docs/plano.md). */}
        <select
          className="postit__move"
          aria-label={`Mover ${card.title}`}
          value={card.status}
          onChange={(event) => onMove(card, event.target.value as CardStatus)}
        >
          {CARD_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="vote"
          aria-label={`Votar em ${card.title}`}
          aria-pressed={card.votedByMe}
          disabled={voting}
          onClick={() => onVote(card)}
        >
          <span aria-hidden="true">▲</span> {card.votesCount}
        </button>
      </footer>
    </article>
  );
}
