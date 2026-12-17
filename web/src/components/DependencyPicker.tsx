import type { Card } from '../api/schemas';
import { STATUS_LABELS } from '../lib/cards';

interface DependencyPickerProps {
  /** Cards que podem virar dependência (todos menos o próprio). */
  candidates: Card[];
  selected: string[];
  onChange: (dependsOn: string[]) => void;
}

/** Lista de caixas de seleção: o mural é pequeno, então não precisa de busca. */
export function DependencyPicker({ candidates, selected, onChange }: DependencyPickerProps) {
  function toggle(id: string, checked: boolean) {
    onChange(checked ? [...selected, id] : selected.filter((current) => current !== id));
  }

  return (
    <fieldset className="field dependencies">
      <legend>Depende de</legend>
      <p className="dependencies__hint">Cards que precisam ser finalizados antes deste.</p>
      {candidates.length === 0 ? (
        <p className="dependencies__empty">Nenhum outro card no mural ainda.</p>
      ) : (
        <ul className="dependencies__list">
          {candidates.map((candidate) => (
            <li key={candidate.id}>
              <label className="dependencies__option">
                <input
                  type="checkbox"
                  checked={selected.includes(candidate.id)}
                  onChange={(event) => toggle(candidate.id, event.target.checked)}
                />
                <span className="dependencies__title">{candidate.title}</span>
                <span className={`dependencies__status dependencies__status--${candidate.status}`}>
                  {STATUS_LABELS[candidate.status]}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
