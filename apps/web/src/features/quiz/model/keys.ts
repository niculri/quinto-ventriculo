// What a key does on a question: S skips, Enter goes on (or shows or confirms), Space shows a short answer or a rubric,
// 1–6 answer in the order on screen, 1 or 2 say whether a short answer was known, and 1–9 mark an essay's criteria.
import { isAnswered } from '@qv/quiz';
import type { Round } from '@qv/quiz';
import type { QuizQuestion } from '@qv/schema';
import { shownCriteria } from './rubric';

export type QuizKeyAction =
  | { kind: 'skip' }
  | { kind: 'next' }
  | { kind: 'reveal' }
  | { kind: 'none' }
  | { kind: 'answer'; original: number }
  | { kind: 'selfAssess'; knewIt: boolean }
  | { kind: 'toggle'; criterion: string }
  | { kind: 'confirm' };

export interface KeyPress {
  key: string;
  /** Enter on a focused button belongs to that button («Siguiente», «Terminar», «Reportar error»…). */
  onButton: boolean;
}

export interface QuestionState {
  round: Round;
  question: QuizQuestion;
  /** A short answer or an essay's rubric is on screen. */
  revealed: boolean;
  /** «Saltar» is offered (`canSkip` with the section's sets). */
  skippable: boolean;
}

function enterAction(press: KeyPress, state: QuestionState, done: boolean): QuizKeyAction | null {
  if (press.onButton) return null;
  if (done) return { kind: 'next' };
  const { question, revealed } = state;
  if (question.kind === 'choice') return { kind: 'none' };
  if (!revealed) return { kind: 'reveal' };
  return question.kind === 'essay' ? { kind: 'confirm' } : { kind: 'none' };
}

function numberAction(n: number, state: QuestionState): QuizKeyAction | null {
  const { round, question: q, revealed } = state;
  if (q.kind === 'choice') {
    if (n > 6) return null;
    const order = round.orders[round.index] ?? q.options.map((_, i) => i);
    const original = order[n - 1];
    return original === undefined ? null : { kind: 'answer', original };
  }
  if (!revealed) return null;
  if (q.kind === 'essay') {
    const criterion = shownCriteria(q.criteria)[n - 1];
    return criterion ? { kind: 'toggle', criterion: criterion.id } : null;
  }
  return n <= 2 ? { kind: 'selfAssess', knewIt: n === 1 } : null;
}

/** null: the key is not the test's (nothing happens and the browser keeps it). */
export function keyAction(press: KeyPress, state: QuestionState): QuizKeyAction | null {
  const { round, question: q, revealed } = state;
  const done = isAnswered(round);
  const { key } = press;
  if (key === 's' || key === 'S') return state.skippable ? { kind: 'skip' } : null;
  if (key === 'Enter') return enterAction(press, state, done);
  if (key === ' ' && q.kind !== 'choice' && !done && !revealed) return { kind: 'reveal' };
  const n = Number(key);
  if (done || !(n >= 1 && n <= 9)) return null;
  return numberAction(n, state);
}
