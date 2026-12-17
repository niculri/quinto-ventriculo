// A copy in this browser of a test's steps not saved yet, by student and section: what could not be sent before the
// page was gone is sent the next time the test is read.
import { z } from 'zod';
import { QuizStep } from '@qv/schema/user';
import { storageKeys } from '../../../shared/lib/storage';

const Kept = z.object({ keptAt: z.number(), steps: QuizStep.array() });

export interface KeptSteps {
  sectionId: string;
  /** When the last of them was given, in this browser's clock. */
  keptAt: number;
  steps: QuizStep[];
}

/** Keeps a section's steps waiting, in order; none forgets them. */
export function keepWaiting(
  owner: string,
  quizId: string,
  sectionId: string,
  steps: readonly QuizStep[],
  keptAt: number,
): void {
  const key = storageKeys.quizWaiting(owner, quizId, sectionId);
  try {
    if (steps.length) localStorage.setItem(key, JSON.stringify({ keptAt, steps }));
    else localStorage.removeItem(key);
  } catch {
    // only on the page until it is sent
  }
}

/** What waits of a test, section by section; what cannot be read is dropped. */
export function readWaiting(owner: string, quizId: string): KeptSteps[] {
  const prefix = storageKeys.quizWaiting(owner, quizId);
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .flatMap((key) => {
        const kept = parse(localStorage.getItem(key));
        if (!kept) localStorage.removeItem(key);
        return kept ? [{ sectionId: key.slice(prefix.length), ...kept }] : [];
      });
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
