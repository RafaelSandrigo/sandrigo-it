import { useCallback, useEffect, useState } from 'react';
import type { CardFormValues } from './api/client';
import type { Card, CardStatus } from './api/schemas';
import { Board } from './components/Board';
import { CardModal } from './components/CardModal';
import { useCards, useCreateCard, useDeleteCard, useMoveCard, useToggleVote, useUpdateCard } from './hooks/useCards';
import { dependencyWarning, errorMessage } from './lib/cards';
import { rememberAuthor } from './lib/identity';

type ModalState = { mode: 'create' } | { mode: 'edit'; card: Card } | null;

const NOTICE_MS = 5_000;

/** Aviso que some sozinho (erros fora do modal, como um voto recusado). */
function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);
  return [notice, setNotice] as const;
}

export function App() {
  const cards = useCards();
  const createCard = useCreateCard();
  const updateCard = useUpdateCard();
  const deleteCard = useDeleteCard();
  const toggleVote = useToggleVote();
  const moveCard = useMoveCard();
  const [modal, setModal] = useState<ModalState>(null);
  const [notice, setNotice] = useNotice();

  const closeModal = useCallback(() => {
    setModal(null);
    createCard.reset();
    updateCard.reset();
    deleteCard.reset();
  }, [createCard, updateCard, deleteCard]);

  function save(values: CardFormValues) {
    const warning = dependencyWarning(values.title, values.dependsOn, values.status, cards.data ?? []);
    const done = {
      onSuccess: () => {
        rememberAuthor(values.authorName);
        closeModal();
        setNotice(warning);
      },
    };
    if (modal?.mode === 'edit') {
      updateCard.mutate({ id: modal.card.id, values }, done);
    } else {
      createCard.mutate(values, done);
    }
  }

  function vote(card: Card) {
    toggleVote.mutate(card.id, { onError: (error) => setNotice(errorMessage(error)) });
  }

  function move(card: Card, status: CardStatus) {
    // Só avisa: quem decide se dá para adiantar o card é o grupo (docs/plano.md#dependências).
    setNotice(dependencyWarning(card.title, card.dependsOn, status, cards.data ?? []));
    moveCard.mutate({ id: card.id, status }, { onError: (error) => setNotice(errorMessage(error)) });
  }

  const editing = modal?.mode === 'edit' ? modal.card : undefined;
  const mutationError = editing ? (updateCard.error ?? deleteCard.error) : createCard.error;

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Mural de mods</h1>
          <p className="header__subtitle">Ideias de mods de Terraria. Crie, vote e mova as ideias entre as colunas.</p>
        </div>
        <button type="button" className="button button--primary" onClick={() => setModal({ mode: 'create' })}>
          Nova ideia
        </button>
      </header>

      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}

      <main>
        {cards.isPending && <p className="status-message">Carregando o mural…</p>}
        {cards.isError && !cards.data && (
          <p className="status-message" role="alert">
            Não foi possível carregar o mural. Tentando de novo…
          </p>
        )}
        {cards.data && (
          <Board
            cards={cards.data}
            votingId={toggleVote.isPending ? (toggleVote.variables ?? null) : null}
            onOpen={(card) => setModal({ mode: 'edit', card })}
            onVote={vote}
            onMove={move}
          />
        )}
      </main>

      {modal && (
        <CardModal
          key={editing?.id ?? 'new'}
          card={editing}
          cards={cards.data ?? []}
          saving={createCard.isPending || updateCard.isPending}
          deleting={deleteCard.isPending}
          error={mutationError}
          onSave={save}
          onDelete={editing ? () => deleteCard.mutate(editing.id, { onSuccess: closeModal }) : undefined}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
