// The practice test progress domain: what is saved per section, the rounds and the answers.
import type { AnswerInfo, QuizStep } from '@qv/schema/user';

export type {
  AnswerInfo,
  OpenRound,
  QuestionStatus,
  QuizHistory,
  QuizStep,
  RoundInfo,
  SavedQuiz,
  SavedSection,
} from '@qv/schema/user';

export const OPEN_ROUNDS = 5;

/** A step's answers in the order the database takes them: its `answer`, then its `answers`. */
export const answersOf = (step: QuizStep): AnswerInfo[] => [
  ...(step.answer ? [step.answer] : []),
  ...(step.answers ?? []),
];

/** Under the 64 KiB a browser lets the requests sent with `keepalive` carry at once. */
const KEEPALIVE_BYTES = 60_000;

/** The body of a request, if it is small enough to go with `keepalive`; null if not. */
export function keepaliveBody(payload: unknown): string | null {
  const body = JSON.stringify(payload);
  return new TextEncoder().encode(body).length <= KEEPALIVE_BYTES ? body : null;
}

/** How far back a section's history reads: its last rounds with an answer and its last answers. */
export const HISTORY_ROUNDS = 200;
export const HISTORY_ANSWERS = 1000;

/**
 * The database refused a step for what it says (too large, over the day's quota, not allowed): sending it again fails
 * the same, so it is dropped and the steps after it are still saved.
 */
export class StepRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StepRefusedError';
  }
}
