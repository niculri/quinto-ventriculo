// What a question says once answered: right or wrong (with the letter of the right one), known or to review, or
// without an answer because the time ran out.
import { LETTERS } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import { verdictStrings as s } from './strings/verdict.strings';

export interface Verdict {
  good: boolean;
  text: string;
}

export function verdictOf(
  question: QuizQuestion,
  answer: { correct: boolean; timedOut?: true } | null,
  order: number[],
): Verdict | null {
  if (!answer) return null;
  if (answer.timedOut) {
    const letter = question.kind === 'choice' ? LETTERS[order.indexOf(question.correct)] : null;
    return { good: false, text: letter ? s.verdict.timedOutChoice(letter) : s.verdict.timedOut };
  }
  if (question.kind === 'choice') {
    return answer.correct
      ? { good: true, text: s.verdict.right }
      : { good: false, text: s.verdict.wrong(LETTERS[order.indexOf(question.correct)]!) };
  }
  return answer.correct
    ? { good: true, text: s.verdict.knew }
    : { good: false, text: s.verdict.review };
}
