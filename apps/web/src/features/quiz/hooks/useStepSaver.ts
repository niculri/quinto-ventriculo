// The saver of a section's steps (`api/StepSaver.ts`), its state for the page, and the browser's «leave?» while it saves.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { QuizRepository } from '../api/repository';
import { StepSaver } from '../api/StepSaver';

export function useStepSaver(repository: QuizRepository) {
  const [saver] = useState(() => new StepSaver(repository));
  const status = useSyncExternalStore(saver.subscribe, () => statusOf(saver));

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saver.pending) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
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
