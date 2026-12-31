// What a deck list saves of its switches, and «Estudiar» on something off: it turns it on, restores a removed course
// to Inicio, goes to study and leaves the notice to undo that when coming back to a list of the same deck.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import type { DeckActivation } from '@qv/schema/user';
import { paths } from '../../../shared/lib/paths';
import type { FromQuery } from '../../../shared/lib/paths';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { usePreferences, useSavePreferences, useSetActivation } from '../../progress/queries';
import { activationNotice } from '../model/activationNotice';

export function useDeckSwitches(rootId: string, courseId: string) {
  const stored = useSyncExternalStore(activationNotice.subscribe, activationNotice.get);
  const activate = useSetActivation();
  const { prefs } = usePreferences();
  const savePrefs = useSavePreferences({ answers: false });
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
  const restoreCourse = (changes: DeckActivation[]) => {
    if (!prefs || !changes.some((c) => c.active) || !prefs.removedCourses.includes(courseId))
      return;
    savePrefs.mutate({
      from: prefs,
      to: { ...prefs, removedCourses: prefs.removedCourses.filter((id) => id !== courseId) },
    });
  };
  const save = (changes: DeckActivation[]) => {
    activationNotice.clear();
    activate.mutate(changes);
    restoreCourse(changes);
  };
  /** `query` goes with the study's address, like the gymkana's way back. */
  const turnOnAndStudy = (deck: CourseDeckNode, changes: DeckActivation[], query?: FromQuery) => {
    setStarting(deck.id);
    restoreCourse(changes);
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
