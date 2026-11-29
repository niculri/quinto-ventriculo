// What the student did with each question of a test, from quiz_question_status(): only the answers to the question
// as it is today count (a changed key starts over, an undone one too; an explanation fixed does not), also its
// first attempt.
import type { QuestionRecord } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import type { QuestionStatus } from '@qv/schema/user';

/**
 * Whether an answer to that version counts: from `since` to the current one (a later one was undone); one saved
 * without a version, only if the question's answer never changed.
 */
export const countsSince = (version: number | null, since: number, current?: number) =>
  version === null
    ? since === 1
    : version >= since && (current === undefined || version <= current);

/** The versions of a question that count, the oldest first. */
function kept(statuses: readonly QuestionStatus[], since: number, current?: number) {
  return statuses
    .filter((s) => s.attempts > 0 && countsSince(s.version, since, current))
    .sort((a, b) => (a.version ?? 0) - (b.version ?? 0));
}

function byQuestionOf(statuses: readonly QuestionStatus[]) {
  const out = new Map<string, QuestionStatus[]>();
  for (const s of statuses) out.set(s.questionId, [...(out.get(s.questionId) ?? []), s]);
  return out;
}

export function questionRecords(
  statuses: readonly QuestionStatus[],
  questions: Iterable<Pick<QuizQuestion, 'id' | 'version' | 'answerVersion'>>,
): Map<string, QuestionRecord> {
  const byQuestion = byQuestionOf(statuses);
  const out = new Map<string, QuestionRecord>();
  for (const q of questions) {
    const counted = kept(byQuestion.get(q.id) ?? [], q.answerVersion ?? 1, q.version);
    const last = counted.at(-1);
    if (!last) continue;
    out.set(q.id, {
      seen: true,
      everWrong: counted.some((s) => s.everWrong),
      lastWrong: !last.lastCorrect,
    });
  }
  return out;
}

/** Whether the first attempt that counts was right, for each question answered since its answer last changed. */
export function firstAttempts(
  statuses: readonly QuestionStatus[],
  questions: Iterable<Pick<QuizQuestion, 'id' | 'version' | 'answerVersion'>>,
): Map<string, boolean> {
  const byQuestion = byQuestionOf(statuses);
  const out = new Map<string, boolean>();
  for (const q of questions) {
    const first = kept(byQuestion.get(q.id) ?? [], q.answerVersion ?? 1, q.version)[0];
    if (first) out.set(q.id, first.firstCorrect);
  }
  return out;
}
