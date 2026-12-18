// The saver of a section's steps (`api/StepSaver.ts`), its state for the page, what waits sent as the page hides or is
// left, and the browser's «leave?» only when leaving could lose something.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { QuizRepository } from '../api/repository';
import { StepSaver } from '../api/StepSaver';

export function useStepSaver(repository: QuizRepository) {
  const [saver] = useState(() => new StepSaver(repository));
  const status = useSyncExternalStore(saver.subscribe, () => statusOf(saver));

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saver.atRisk) e.preventDefault();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saver.hide();
      else saver.shown();
    };
    // `pagehide` too: some browsers close a tab without telling it is hidden.
    const onPageHide = () => {
      saver.hide();
    };
    const onPageShow = () => {
      if (document.visibilityState === 'visible') saver.shown();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      void saver.flush();
    };
  }, [saver]);

  return { saver, status };
}

type SaveStatus = 'failed' | 'refused' | 'saving' | 'saved';

/** What the page says: a failure that «Reintentar» can fix first, then a step refused, then whether it saves. */
function statusOf(saver: StepSaver): SaveStatus {
  if (saver.failed) return 'failed';
  if (saver.refused) return 'refused';
  return saver.pending ? 'saving' : 'saved';
}
