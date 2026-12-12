// A study session as a usage event: the deck, the cards answered and the time with the tab visible, from opening it
// until leaving or until nothing is left today; gives back whether nothing is left.
import { useRef } from 'react';
import { isDone } from '@qv/study';
import type { StudyState } from '@qv/study';
import { useActivitySpan } from '../../usage/hooks/useActivitySpan';

export function useStudyActivity(deckId: string, state: StudyState): boolean {
  const done = isDone(state);
  const answered = state.answeredInSession;
  const sentRef = useRef(0);
  useActivitySpan(done ? null : deckId, (deck, seconds, visit) => {
    const cards = Math.max(0, answered - sentRef.current);
    sentRef.current = answered;
    return seconds > 0 || cards > 0 ? { kind: 'study_session', deck, visit, cards, seconds } : null;
  });
  return done;
}
