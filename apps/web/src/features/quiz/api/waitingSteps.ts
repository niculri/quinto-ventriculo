// A copy in this browser of a test's steps not saved yet, by student, section and the saver that holds them: what
// could not be sent before the page was gone is sent the next time the test is read.
import { z } from 'zod';
import { QuizStep } from '@qv/schema/user';
import { storageKeys } from '../../../shared/lib/storage';

const Kept = z.object({ keptAt: z.number(), steps: QuizStep.array() });

export interface KeptSteps {
  sectionId: string;
  /** The saver that kept them: two pages (or tabs) never write over each other's copy. */
  keeper: string;
  /** When the last of them was given, in this browser's clock. */
  keptAt: number;
  steps: QuizStep[];
}

/** Keeps a saver's steps of a section waiting, in order; none forgets them. */
export function keepWaiting(
  owner: string,
  kept: Omit<KeptSteps, 'steps'> & { quizId: string },
  steps: readonly QuizStep[],
): void {
  const key = storageKeys.quizWaiting(owner, kept.quizId, kept.sectionId, kept.keeper);
  try {
    if (steps.length) localStorage.setItem(key, JSON.stringify({ keptAt: kept.keptAt, steps }));
    else localStorage.removeItem(key);
  } catch {
    // only on the page until it is sent
  }
}

/** What waits of a test, the oldest first; what cannot be read is dropped. */
export function readWaiting(owner: string, quizId: string): KeptSteps[] {
  const prefix = storageKeys.quizWaiting(owner, quizId);
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .flatMap((key) => {
        const kept = parse(localStorage.getItem(key));
        const rest = key.slice(prefix.length);
        const at = rest.lastIndexOf('/');
        const sectionId = rest.slice(0, Math.max(at, 0));
        const keeper = rest.slice(at + 1);
        if (!kept || !sectionId || !keeper) {
          localStorage.removeItem(key);
          return [];
        }
        return [{ sectionId, keeper, ...kept }];
      })
      .sort((a, b) => a.keptAt - b.keptAt);
  } catch {
    return [];
  }
}

function parse(text: string | null): z.infer<typeof Kept> | null {
  try {
    const kept = Kept.safeParse(JSON.parse(text ?? 'null'));
    return kept.success ? kept.data : null;
  } catch {
    return null;
  }
}
