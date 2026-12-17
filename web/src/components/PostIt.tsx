import type { Card } from '../api/schemas';
import { tiltOf } from '../lib/cards';

interface PostItProps {
  card: Card;
  voting: boolean;
  onOpen: (card: Card) => void;
  onVote: (card: Card) => void;
}

export function PostIt({ card, voting, onOpen, onVote }: PostItProps) {
  return (
    <article className={`postit postit--${card.status} postit--tilt-${tiltOf(card.id)}`}>
      <button type="button" className="postit__open" aria-label={`Abrir ${card.title}`} onClick={() => onOpen(card)}>
        {card.imageUrl && <img className="postit__image" src={card.imageUrl} alt="" loading="lazy" />}
        <h3 className="postit__title">{card.title}</h3>
        {card.description && <p className="postit__description">{card.description}</p>}
      </button>
      <footer className="postit__footer">
        <span className="postit__author">por {card.authorName}</span>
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
