// The port of the practice test progress: what the Supabase adapter and the in-memory repository implement.
import type { OpenRound, QuestionStatus, QuizHistory, QuizStep, SavedQuiz } from './model';

export interface QuizRepository {
  load: (quizId: string) => Promise<SavedQuiz>;
  save: (step: QuizStep) => Promise<void>;
  openRounds: () => Promise<OpenRound[]>;
  history: (quizId: string, sectionId: string) => Promise<QuizHistory>;
  /** Every question of the test the student answered, by version: its attempts, first and last, and any wrong. */
  questionStatus: (quizId: string) => Promise<QuestionStatus[]>;
}
