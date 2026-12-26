// What a deck list saves of its switches, and «Estudiar» on something off: it turns it on, goes to study it and leaves
// the notice to undo that, shown when coming back to a list of the same deck (armed when this one goes away).
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import type { DeckActivation } from '@qv/schema/user';
import { paths } from '../../../shared/lib/paths';
import type { FromQuery } from '../../../shared/lib/paths';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { useSetActivation } from '../../progress/queries';
import { activationNotice } from '../model/activationNotice';

export function useDeckSwitches(rootId: string) {
  const stored = useSyncExternalStore(activationNotice.subscribe, activationNotice.get);
  const activate = useSetActivation();
  const navigate = useNavigate();
  const [starting, setStarting] = useState<string | null>(null);
  const shownRef = useRef(false);
  useEffect(() => {
    return () => activationNotice.arm(rootId);
  }, [rootId]);
  // Before the next page is seen: an effect would go later, and a save that ends in between would take them to study.
  useLayoutEffect(() => {
    shownRef.current = true;
    return () => {
      shownRef.current = false;
    };
  }, []);
  const save = (changes: DeckActivation[]) => {
    activationNotice.clear();
    activate.mutate(changes);
  };
  /** `query` goes with the study's address, like the gymkana's way back. */
  const turnOnAndStudy = (deck: CourseDeckNode, changes: DeckActivation[], query?: FromQuery) => {
    setStarting(deck.id);
    activate.mutateAsync(changes).then(
      () => {
        activationNotice.show(
          rootId,
          deck.label,
          changes.map((c) => ({ ...c, active: false })),
        );
        // Whoever left the list while it saved stays where they went; the notice waits for their way back.
        if (shownRef.current) void navigate(paths.deckStudy(deck.ref, query));
        else activationNotice.arm(rootId);
      },
      // The failure is shown under the list, from the mutation.
      () => setStarting(null),
    );
  };
  return {
    notice: stored?.rootId === rootId && stored.armed ? stored : null,
    failed: activate.isError,
    starting,
    save,
    turnOnAndStudy,
  };
}
