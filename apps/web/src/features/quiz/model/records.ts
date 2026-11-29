// What the student did with each question of a test, from quiz_question_status(): only the answers to the question
// as it is today count (a changed key starts over; an explanation fixed does not).
import type { QuestionRecord } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import type { QuestionStatus } from '@qv/schema/user';

/** Answers saved without a version count only if the question's answer never changed. */
const counts = (s: QuestionStatus, since: number) =>
  s.version === null ? since === 1 : s.version >= since;

export function questionRecords(
  statuses: readonly QuestionStatus[],
  questions: Iterable<Pick<QuizQuestion, 'id' | 'answerVersion'>>,
): Map<string, QuestionRecord> {
  const byQuestion = new Map<string, QuestionStatus[]>();
  for (const s of statuses)
    byQuestion.set(s.questionId, [...(byQuestion.get(s.questionId) ?? []), s]);
  const out = new Map<string, QuestionRecord>();
  for (const q of questions) {
    const since = q.answerVersion ?? 1;
    const kept = (byQuestion.get(q.id) ?? [])
      .filter((s) => s.attempts > 0 && counts(s, since))
      .sort((a, b) => (a.version ?? 0) - (b.version ?? 0));
    const last = kept.at(-1);
    if (!last) continue;
    out.set(q.id, {
      seen: true,
      everWrong: kept.some((s) => s.everWrong),
      lastWrong: !last.lastCorrect,
    });
  }
  return out;
}
