// Copies each card's priority in the content to the student's row when they differ, once the deck and its rows are read:
// the database counts what was seen by the row's priority (home page, pace), and rows of before have none.
import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DeckDetail } from '@qv/schema';
import { prioritiesToCopy } from '@qv/study';
import { useStudyRepository } from '../api/context';
import { studyKeys } from '../api/queries';
import type { CardPriority, StoredCard } from '../api/repository';

export function useCopyPriorities(deck: DeckDetail | undefined, rows: StoredCard[] | undefined) {
  const study = useStudyRepository();
  const client = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (cards: CardPriority[]) => study.setCardPriorities(cards),
    // Only the progress is read again: the cards being studied stay as they are.
    onSuccess: () => client.invalidateQueries({ queryKey: studyKeys.everyProgress }),
  });
  useEffect(() => {
    if (!deck || !rows) return;
    const cards = prioritiesToCopy(deck.cards, rows);
    if (cards.length) mutate(cards);
  }, [deck, rows, mutate]);
}
