// Sends the steps of a test that an earlier page left waiting in this browser. If the section was saved later (from
// another device, or the same steps arrived as the page went), its answers still go, but on the round saved there.
import { StepRefusedError } from './repository';
import type { QuizRepository, QuizStep, SavedQuiz, SavedSection } from './repository';
import { keepWaiting, readWaiting } from './waitingSteps';

/** A step kept, sent on the section as it was saved later: its answers and its round's info, nothing else. */
function onto(step: QuizStep, saved: SavedSection): QuizStep {
  const { quizId, sectionId, roundInfo, answer, answers } = step;
  return {
    quizId,
    sectionId,
    round: saved.round,
    ...(roundInfo ? { roundInfo } : {}),
    ...(answer ? { answer } : {}),
    ...(answers ? { answers } : {}),
  };
}

/**
 * Sends what waits of a test, except in the sections a saver of this page still holds; false if some could not be
 * sent (it stays for the next time).
 */
export async function sendKept(
  repository: QuizRepository,
  quizId: string,
  busy: ReadonlySet<string>,
): Promise<boolean> {
  const owner = repository.owner();
  if (!owner) return true;
  const kept = readWaiting(owner, quizId).filter((k) => !busy.has(k.sectionId));
  if (!kept.length) return true;
  let saved: SavedQuiz;
  try {
    saved = await repository.load(quizId);
  } catch {
    return false;
  }
  let all = true;
  for (const entry of kept) {
    const later = saved[entry.sectionId];
    const left = await sendSection(
      repository,
      entry.steps,
      later && Date.parse(later.updatedAt) >= entry.keptAt ? later : null,
    );
    keepWaiting(owner, quizId, entry.sectionId, left, entry.keptAt);
    if (left.length) all = false;
  }
  return all;
}

/** Sends a section's steps in order until one fails; returns those not sent. A refused step is dropped. */
async function sendSection(
  repository: QuizRepository,
  steps: QuizStep[],
  stale: SavedSection | null,
): Promise<QuizStep[]> {
  const left = [...steps];
  for (const step of steps) {
    try {
      await repository.save(stale ? onto(step, stale) : step);
    } catch (e) {
      if (!(e instanceof StepRefusedError)) break;
    }
    left.shift();
  }
  return left;
}
