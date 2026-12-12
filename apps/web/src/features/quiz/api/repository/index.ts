// The practice test progress: its domain, the port, the Supabase adapter and the in-memory repository.
export { HISTORY_ANSWERS, HISTORY_ROUNDS, OPEN_ROUNDS, StepRefusedError } from './model';
export type {
  AnswerInfo,
  QuizHistory,
  QuizStep,
  RoundInfo,
  SavedQuiz,
  SavedSection,
} from './model';
export type { QuizRepository } from './port';
export { supabaseQuizRepository } from './supabase';
export { localQuizRepository } from './memory';
