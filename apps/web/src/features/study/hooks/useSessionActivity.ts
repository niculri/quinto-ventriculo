// A study session as a usage event: the deck, the cards answered and the time with the tab visible, from opening it
// until leaving or until nothing is left; `final` marks an assessment's final review.
import { useRef } from 'react';
import { useActivitySpan } from '../../usage/hooks/useActivitySpan';

export function useSessionActivity(
  deckId: string,
  session: { answered: number; finished: boolean; final: boolean },
) {
  const { answered, finished, final } = session;
  const sentRef = useRef(0);
  useActivitySpan(finished ? null : deckId, (deck, seconds, visit) => {
    const cards = Math.max(0, answered - sentRef.current);
    sentRef.current = answered;
    return seconds > 0 || cards > 0
      ? { kind: 'study_session', deck, visit, cards, seconds, final, finished }
      : null;
  });
}
