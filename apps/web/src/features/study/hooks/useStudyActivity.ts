// A study session of a deck as a usage event, until leaving or until nothing is left today; gives back whether nothing
// is left.
import { isDone } from '@qv/study';
import type { StudyState } from '@qv/study';
import { useSessionActivity } from './useSessionActivity';

export function useStudyActivity(deckId: string, state: StudyState): boolean {
  const done = isDone(state);
  useSessionActivity(deckId, { answered: state.answeredInSession, finished: done, final: false });
  return done;
}
