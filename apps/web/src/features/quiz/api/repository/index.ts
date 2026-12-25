// The practice test progress: its domain, the port, the adapter over the API and the in-memory repository.
export {
  HISTORY_ANSWERS,
  HISTORY_ROUNDS,
  OPEN_ROUNDS,
  StepRefusedError,
  answersOf,
  keepaliveBody,
} from './model';
export type {
  AnswerInfo,
  QuizHistory,
  QuizStep,
  RoundInfo,
  SavedQuiz,
  SavedSection,
} from './model';
export type { QuizRepository, SaveOptions } from './port';
export { remoteQuizRepository } from './remote';
export { localQuizRepository } from './memory';
