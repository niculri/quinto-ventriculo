// Zod schemas of the student's practice test progress: what is saved per section, the rounds and the answers.
import { z } from 'zod';
import { rpcContract } from '../database/contract';
import type { UsersContracts } from './functions';

/** Has to be @qv/quiz's `RoundOrigin` (a test in the web checks it). */
export const RoundOrigin = z.enum(['cover', 'restart', 'repeat_all', 'repeat_wrong']);

export const SavedSection = z.object({
  preferences: z.unknown(),
  round: z.unknown(),
  updatedAt: z.string(),
});
export type SavedSection = z.infer<typeof SavedSection>;

export const SavedQuiz = z.record(z.string(), SavedSection);
export type SavedQuiz = z.infer<typeof SavedQuiz>;

export const RoundInfo = z.object({
  id: z.string(),
  origin: RoundOrigin,
  questionCount: z.number(),
  shuffled: z.boolean(),
  shuffleOptions: z.boolean(),
  startedAt: z.string(),
  finished: z.boolean(),
});
export type RoundInfo = z.infer<typeof RoundInfo>;

export const AnswerInfo = z.object({
  roundId: z.string(),
  questionId: z.string(),
  position: z.number(),
  chosen: z.number().nullable(),
  correct: z.boolean(),
  answeredAt: z.string(),
});
export type AnswerInfo = z.infer<typeof AnswerInfo>;

export const QuizStep = z.object({
  quizId: z.string(),
  sectionId: z.string(),
  preferences: z.unknown().optional(),
  round: z.unknown(),
  roundInfo: RoundInfo.optional(),
  answer: AnswerInfo.optional(),
});
export type QuizStep = z.infer<typeof QuizStep>;

export const OpenRound = z.object({
  quizId: z.string(),
  sectionId: z.string(),
  answered: z.number(),
  questionCount: z.number(),
  updatedAt: z.string(),
});
export type OpenRound = z.infer<typeof OpenRound>;

/** A round's state in quiz_rounds: answered, finished, or replaced or discarded before finishing. */
export const RoundStatus = z.enum(['active', 'finished', 'abandoned']);

/** The columns of quiz_rounds the history selects, as PostgREST gives them. */
export const QuizRoundRow = z.object({
  id: z.string(),
  origin: RoundOrigin,
  question_count: z.number(),
  answered: z.number(),
  correct: z.number(),
  status: RoundStatus,
  started_at: z.string(),
  finished_at: z.string().nullable(),
});

/** The columns of quiz_answers the history selects. */
export const QuizAnswerRow = z.object({
  round_id: z.string(),
  question_id: z.string(),
  position: z.number(),
  correct: z.boolean(),
  answered_at: z.string(),
});

export const PastRound = z.object({
  id: z.string(),
  origin: RoundOrigin,
  questionCount: z.number(),
  answered: z.number(),
  correct: z.number(),
  status: RoundStatus,
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type PastRound = z.infer<typeof PastRound>;

export const PastAnswer = z.object({
  roundId: z.string(),
  questionId: z.string(),
  position: z.number(),
  correct: z.boolean(),
  answeredAt: z.string(),
});
export type PastAnswer = z.infer<typeof PastAnswer>;

/** A test section's last rounds with an answer (the latest first) and its last answers. */
export const QuizHistory = z.object({ rounds: PastRound.array(), answers: PastAnswer.array() });
export type QuizHistory = z.infer<typeof QuizHistory>;

export const QUIZ_RPC = {
  save_quiz_progress: rpcContract(
    z.object({ p: QuizStep.extend({ preferences: z.json().optional(), round: z.json() }) }),
    z.null(),
  ),
} satisfies UsersContracts;
