// The practice test progress domain: what is saved per section, the rounds and the answers.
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

/** How far back a section's history reads: its last rounds with an answer and its last answers. */
export const HISTORY_ROUNDS = 200;
export const HISTORY_ANSWERS = 1000;
