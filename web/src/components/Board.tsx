import { CARD_STATUSES, type Card } from '../api/schemas';
import { groupByStatus, STATUS_LABELS } from '../lib/cards';
import { PostIt } from './PostIt';

interface BoardProps {
  cards: Card[];
  votingId: string | null;
  onOpen: (card: Card) => void;
  onVote: (card: Card) => void;
}

export function Board({ cards, votingId, onOpen, onVote }: BoardProps) {
  const groups = groupByStatus(cards);
  return (
    <div className="board">
      {CARD_STATUSES.map((status) => (
        <section key={status} className={`column column--${status}`} aria-label={STATUS_LABELS[status]}>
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
                <PostIt key={card.id} card={card} voting={votingId === card.id} onOpen={onOpen} onVote={onVote} />
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
