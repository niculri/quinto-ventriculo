// The port of the practice test progress: what the Supabase adapter and the in-memory repository implement.
import type { OpenRound, QuestionStatus, QuizHistory, QuizStep, SavedQuiz } from './model';

export interface SaveOptions {
  /** Sent so it still arrives after the page is gone (as the page hides), when the step is small enough. */
  keepalive?: boolean;
}

export interface QuizRepository {
  load: (quizId: string) => Promise<SavedQuiz>;
  save: (step: QuizStep, options?: SaveOptions) => Promise<void>;
  /** Whose progress it saves (what waits in this browser is kept apart by it); null while nobody is signed in. */
  owner: () => string | null;
  openRounds: () => Promise<OpenRound[]>;
  history: (quizId: string, sectionId: string) => Promise<QuizHistory>;
  /** Every question of the test the student answered, by version: its attempts, first and last, and any wrong. */
  questionStatus: (quizId: string) => Promise<QuestionStatus[]>;
}
