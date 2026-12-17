// Zod schemas of the student's practice test progress: what is saved per section, the rounds and the answers.
import { z } from 'zod';
import { rpcContract } from '../database/contract';
import { ESSAY_CRITERION_ID, ESSAY_MAX_CRITERIA } from '../quiz/quizzes';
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

export const AnswerInfo = z
  .object({
    roundId: z.string(),
    questionId: z.string(),
    position: z.number(),
    chosen: z.number().nullable(),
    correct: z.boolean(),
    answeredAt: z.string(),
    /** The version of the question it answers (the content database's); the gymkana sends none. */
    questionVersion: z.number().int().min(1).max(32767).optional(),
    /** An essay's criteria the student marked; never its text, which stays in their browser. */
    criteria: z.array(z.string().regex(ESSAY_CRITERION_ID)).max(ESSAY_MAX_CRITERIA).optional(),
    /** An essay's points, from the criteria marked: as the column keeps it, with two decimals. */
    score: z.number().min(0).max(9999.99).optional(),
  })
  .refine((a) => (a.criteria === undefined) === (a.score === undefined), {
    error: 'los criterios y el puntaje van juntos',
  })
  .refine((a) => a.criteria === undefined || a.chosen === null, {
    error: 'una pregunta de desarrollo no tiene alternativa elegida',
  });
export type AnswerInfo = z.infer<typeof AnswerInfo>;

/**
 * The answers a round restored with a new id brings from the round it was (a question of the test was removed and
 * the later places moved): [its place there, its place in the new round] for each one.
 */
export const MovedAnswers = z.object({
  fromRound: z.string(),
  positions: z
    .array(z.tuple([z.number().int().min(0).max(9999), z.number().int().min(0).max(9999)]))
    .max(10000),
});
export type MovedAnswers = z.infer<typeof MovedAnswers>;

/** The most answers one step brings (save_quiz_progress() refuses more). */
export const QUIZ_STEP_MAX_ANSWERS = 50;

export const QuizStep = z.object({
  quizId: z.string(),
  sectionId: z.string(),
  preferences: z.unknown().optional(),
  round: z.unknown(),
  roundInfo: RoundInfo.optional(),
  /** One answer: what a web of before sends, and what a page gives the saver for each step. */
  answer: AnswerInfo.optional(),
  /** The answers of several steps saved together, after `answer`; a database of before ignores them. */
  answers: z.array(AnswerInfo).max(QUIZ_STEP_MAX_ANSWERS).optional(),
  /** Goes with the new round's `roundInfo`; a database of before ignores it. */
  moved: MovedAnswers.optional(),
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
  question_version: z.number().nullable(),
  score: z.number().nullable(),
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
  /** The version of the question it answered; null before versions were saved, and in the gymkana. */
  questionVersion: z.number().nullable(),
  /** An essay's points; absent in any other question. */
  score: z.number().optional(),
});
export type PastAnswer = z.infer<typeof PastAnswer>;

/** A test section's last rounds with an answer (the latest first) and its last answers. */
export const QuizHistory = z.object({ rounds: PastRound.array(), answers: PastAnswer.array() });
export type QuizHistory = z.infer<typeof QuizHistory>;

/** `quiz_question_status()`: [question, version or null, attempts, first right, last right, ever wrong]. */
const QuestionStatusRows = z.array(
  z.tuple([z.string(), z.number().nullable(), z.number(), z.boolean(), z.boolean(), z.boolean()]),
);

/** What the student did with one version of a question of a test (null: answered before versions were saved). */
export const QuestionStatus = z.object({
  questionId: z.string(),
  version: z.number().nullable(),
  attempts: z.number(),
  firstCorrect: z.boolean(),
  lastCorrect: z.boolean(),
  everWrong: z.boolean(),
});
export type QuestionStatus = z.infer<typeof QuestionStatus>;

export const QUIZ_RPC = {
  save_quiz_progress: rpcContract(
    z.object({ p: QuizStep.extend({ preferences: z.json().optional(), round: z.json() }) }),
    z.null(),
  ),
  quiz_question_status: rpcContract(z.object({ p_quiz_id: z.string() }), QuestionStatusRows),
} satisfies UsersContracts;
