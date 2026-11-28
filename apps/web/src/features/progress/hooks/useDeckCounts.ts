// What is left today in each deck of a tree, as Anki's deck list counts it, its mastery and how many of its cards were
// seen, computed again when a card comes due; with `turningOn`, the counts as they would be once that is turned on.
import { useEffect, useState } from 'react';
import type { DeckDetail } from '@qv/schema';
import type { DeckActivation } from '@qv/schema/user';
import { deckCounts, masteryByDeck, nextCountChange, seenByDeck, withActivations } from '@qv/study';
import { readClock } from '../../../shared/lib/clock';
import { useStudyData } from '../queries';

const NOTHING: readonly DeckActivation[] = [];

export function useDeckCounts(
  deck: DeckDetail | undefined,
  turningOn: readonly DeckActivation[] = NOTHING,
) {
  const study = useStudyData(deck);
  // Computed when something changed or a card came due, not every minute.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!study.data) return;
    const at = nextCountChange(study.data);
    if (at === null) return;
    const id = setTimeout(() => setTick((t) => t + 1), Math.min(at - Date.now() + 50, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [study.data, tick]);
  // The counts read the clock: it is read again with new data and with each tick.
  const now = readClock(study.data, tick);
  const counted =
    study.data && turningOn.length
      ? { ...study.data, plan: withActivations(study.data.plan, turningOn) }
      : study.data;
  const counts = counted ? deckCounts(counted, now) : undefined;
  const mastery = study.data ? masteryByDeck(study.data, now) : undefined;
  const seen = study.data ? seenByDeck(study.data) : undefined;
  return { ...study, counts, mastery, seen };
}
