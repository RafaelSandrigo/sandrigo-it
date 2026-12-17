import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type CardFormValues } from '../api/client';
import type { Card } from '../api/schemas';

const CARDS_KEY = ['cards'] as const;
// Sem tempo real no MVP: a lista recarrega a cada 30 s e ao voltar para a aba (padrão do TanStack Query).
const REFRESH_MS = 30_000;

export function useCards() {
  return useQuery({ queryKey: CARDS_KEY, queryFn: api.listCards, refetchInterval: REFRESH_MS });
}

function useCardsCache() {
  const client = useQueryClient();
  return {
    update: (change: (cards: Card[]) => Card[]) =>
      client.setQueryData<Card[]>(CARDS_KEY, (cards) => (cards ? change(cards) : cards)),
    refresh: () => client.invalidateQueries({ queryKey: CARDS_KEY }),
  };
}

export function useCreateCard() {
  const cache = useCardsCache();
  return useMutation({
    mutationFn: (values: CardFormValues) => api.createCard(values),
    onSuccess: (created) => {
      cache.update((cards) => [...cards, created]);
      void cache.refresh();
    },
  });
}

export function useUpdateCard() {
  const cache = useCardsCache();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: CardFormValues }) => api.updateCard(id, values),
    onSuccess: (updated) => {
      cache.update((cards) => cards.map((card) => (card.id === updated.id ? updated : card)));
      void cache.refresh();
    },
  });
}

export function useDeleteCard() {
  const cache = useCardsCache();
  return useMutation({
    mutationFn: (id: string) => api.deleteCard(id),
    onSuccess: (_result, id) => {
      cache.update((cards) => cards.filter((card) => card.id !== id));
      void cache.refresh();
    },
  });
}

export function useToggleVote() {
  const cache = useCardsCache();
  return useMutation({
    mutationFn: (id: string) => api.toggleVote(id),
    onSuccess: (result, id) => {
      cache.update((cards) => cards.map((card) => (card.id === id ? { ...card, ...result } : card)));
    },
  });
}
