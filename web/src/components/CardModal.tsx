import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import type { CardFormValues } from '../api/client';
import { CARD_PRIORITIES, CARD_STATUSES, type Card } from '../api/schemas';
import { errorMessage, imageProblem, PRIORITY_LABELS, STATUS_LABELS } from '../lib/cards';
import { DependencyPicker } from './DependencyPicker';
import { rememberedAuthor } from '../lib/identity';
import { ImageField } from './ImageField';

interface CardModalProps {
  /** Card em edição; ausente ao criar uma ideia nova. */
  card?: Card;
  /** Todos os cards do mural, para escolher dependências. */
  cards: Card[];
  saving: boolean;
  deleting: boolean;
  error: unknown;
  onSave: (values: CardFormValues) => void;
  onDelete?: () => void;
  onClose: () => void;
}

function initialValues(card?: Card): CardFormValues {
  return {
    title: card?.title ?? '',
    description: card?.description ?? '',
    authorName: card?.authorName ?? rememberedAuthor(),
    status: card?.status ?? 'idea',
    priority: card?.priority ?? 'medium',
    dependsOn: card?.dependsOn ?? [],
    image: null,
    removeImage: false,
  };
}

function useCloseOnEscape(onClose: () => void) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);
}

export function CardModal({ card, cards, saving, deleting, error, onSave, onDelete, onClose }: CardModalProps) {
  const titleId = useId();
  const [values, setValues] = useState(() => initialValues(card));
  const [imageError, setImageError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  useCloseOnEscape(onClose);
  useEffect(() => titleInput.current?.focus(), []);

  const set = <K extends keyof CardFormValues>(field: K, value: CardFormValues[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  function pickImage(file: File) {
    const problem = imageProblem(file);
    setImageError(problem);
    if (!problem) {
      setValues((current) => ({ ...current, image: file, removeImage: false }));
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    const pasted = [...event.clipboardData.files].find((file) => file.type.startsWith('image/'));
    if (pasted) {
      event.preventDefault();
      pickImage(pasted);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Uma dependência apagada por outra pessoa enquanto o modal estava aberto seria recusada pela API.
    const known = new Set(cards.map((candidate) => candidate.id));
    onSave({ ...values, dependsOn: values.dependsOn.filter((id) => known.has(id)) });
  }

  const message = imageError ?? (error ? errorMessage(error) : null);
  const heading = card ? 'Editar ideia' : 'Nova ideia';

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onPaste={handlePaste}>
        <form onSubmit={handleSubmit}>
          <h2 id={titleId}>{heading}</h2>

          <label className="field">
            <span>Título</span>
            <input
              ref={titleInput}
              value={values.title}
              maxLength={120}
              required
              onChange={(event) => set('title', event.target.value)}
            />
          </label>

          <label className="field">
            <span>Descrição</span>
            <textarea
              value={values.description}
              maxLength={5000}
              rows={6}
              placeholder="Como funciona, de onde vem, por que seria legal…"
              onChange={(event) => set('description', event.target.value)}
            />
          </label>

          <label className="field">
            <span>Seu nome</span>
            <input
              value={values.authorName}
              maxLength={40}
              required
              onChange={(event) => set('authorName', event.target.value)}
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>Status</span>
              <select value={values.status} onChange={(event) => set('status', event.target.value as Card['status'])}>
                {CARD_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Prioridade</span>
              <select
                value={values.priority}
                onChange={(event) => set('priority', event.target.value as Card['priority'])}
              >
                {CARD_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <DependencyPicker
            candidates={cards.filter((candidate) => candidate.id !== card?.id)}
            selected={values.dependsOn}
            onChange={(dependsOn) => set('dependsOn', dependsOn)}
          />

          <ImageField
            currentUrl={card?.imageUrl ?? null}
            file={values.image}
            removed={values.removeImage}
            onPick={pickImage}
            onRemove={() => setValues((current) => ({ ...current, image: null, removeImage: true }))}
          />

          {message && (
            <p className="form-error" role="alert">
              {message}
            </p>
          )}

          <div className="modal__actions">
            {onDelete && (
              <button
                type="button"
                className="button button--danger"
                disabled={deleting}
                onClick={() => (confirmingDelete ? onDelete() : setConfirmingDelete(true))}
              >
                {confirmingDelete ? 'Confirmar exclusão' : 'Excluir'}
              </button>
            )}
            <span className="modal__spacer" />
            <button type="button" className="button button--secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="button" disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
