// What the student writes and marks in a test's essays before confirming, kept only in this browser, by section and
// for the round on screen: never in the users database, and gone when the round ends or the session does.
import type { Round } from '@qv/quiz';
import { storageKeys } from '../../../shared/lib/storage';

/** What was kept for the section, as it is (checked against the round by `restoreDrafts` of @qv/quiz). */
export function readDrafts(quizId: string, sectionId: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(storageKeys.quizDrafts(quizId, sectionId)) ?? 'null');
  } catch {
    return null;
  }
}

export function keepDrafts(quizId: string, sectionId: string, round: Round | null): void {
  const key = storageKeys.quizDrafts(quizId, sectionId);
  try {
    if (round?.drafts && !round.finished) {
      localStorage.setItem(key, JSON.stringify({ roundId: round.id, drafts: round.drafts }));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // stays on screen until the page is left
  }
}

/** Every test's drafts, once nobody is signed in: what a student wrote does not stay in a browser others may use. */
export function forgetDrafts(): void {
  try {
    const keys = Object.keys(localStorage).filter((k) =>
      k.startsWith(storageKeys.quizDraftsPrefix),
    );
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // nothing kept to forget
  }
}
