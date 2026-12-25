// The user's practice test progress through the API (round and cover choices per section, rounds and answers).
import type { DbErrorLike } from '@qv/schema/database';
import { QUIZ_RPC } from '@qv/schema/user';
import { fromDatabase, toJson } from '../../../../shared/lib/json';
import type { StudentDataClient } from '../../../../shared/lib/studentData';
import type { QuizRepository } from './port';
import {
  HISTORY_ANSWERS,
  HISTORY_ROUNDS,
  OPEN_ROUNDS,
  StepRefusedError,
  keepaliveBody,
} from './model';
import type { QuestionStatus, QuizHistory, SavedQuiz } from './model';

const iso = (at: string) => new Date(at).toISOString();

/**
 * Only the database (which says a code) refuses a step for good, or its size. A 401 (a token that could not be renewed)
 * or 429 can go well later, and so can what answered before the database: an API without the route, a proxy.
 */
const refused = (status: number, code: string | null | undefined) =>
  status === 413 || (!!code && [400, 403, 409].includes(status));

const saveFailure = (status: number, error: DbErrorLike) => {
  const message = `No se pudo guardar tu avance (${error.message}).`;
  return refused(status, error.code) ? new StepRefusedError(message) : new Error(message);
};

export function remoteQuizRepository(client: StudentDataClient): QuizRepository {
  return {
    owner: () => client.user(),
    async load(quizId) {
      const r = await client.rows('read_quiz_progress', { quiz_id: quizId });
      if (r.error) throw new Error(`No se pudo leer tu avance (${r.error.message}).`);
      const out: SavedQuiz = {};
      for (const row of r.data) {
        out[row.section_id] = {
          preferences: row.preferences,
          round: row.round,
          updatedAt: row.updated_at,
        };
      }
      return out;
    },
    async save(step, options = {}) {
      // The round and the cover's choices are opaque to the code (unknown): the database checks their size.
      const args = { p: toJson(step) };
      const keepalive = !!options.keepalive && keepaliveBody(args) !== null;
      const r = await client.call('save_quiz_progress', args, { keepalive });
      if (r.error) throw saveFailure(r.status, r.error);
    },
    async openRounds() {
      const r = await client.rows('read_open_rounds', { limit: OPEN_ROUNDS });
      if (r.error) throw new Error(`No se pudo leer tus tests (${r.error.message}).`);
      return r.data.map((x) => ({
        quizId: x.quiz_id,
        sectionId: x.section_id,
        answered: x.answered,
        questionCount: x.question_count,
        updatedAt: x.updated_at,
      }));
    },
    history: (quizId, sectionId) => readHistory(client, quizId, sectionId),
    questionStatus: (quizId) => readQuestionStatus(client, quizId),
  };
}

/** A section's last rounds with an answer and its last answers, the latest first. */
async function readHistory(
  client: StudentDataClient,
  quizId: string,
  sectionId: string,
): Promise<QuizHistory> {
  const section = { quiz_id: quizId, section_id: sectionId };
  const [rounds, answers] = await Promise.all([
    client.rows('read_quiz_rounds', { ...section, limit: HISTORY_ROUNDS }),
    client.rows('read_quiz_answers', { ...section, limit: HISTORY_ANSWERS }),
  ]);
  const failed = (message: string) => new Error(`No se pudo leer tus rondas (${message}).`);
  if (rounds.error) throw failed(rounds.error.message);
  if (answers.error) throw failed(answers.error.message);
  return {
    rounds: rounds.data.map((r) => ({
      id: r.id,
      origin: r.origin,
      questionCount: r.question_count,
      answered: r.answered,
      correct: r.correct,
      status: r.status,
      startedAt: iso(r.started_at),
      finishedAt: r.finished_at === null ? null : iso(r.finished_at),
    })),
    answers: answers.data.map((a) => ({
      roundId: a.round_id,
      questionId: a.question_id,
      position: a.position,
      correct: a.correct,
      answeredAt: iso(a.answered_at),
      questionVersion: a.question_version,
      ...(a.score === null ? {} : { score: a.score }),
    })),
  };
}

/** quiz_question_status(), as the app names it. */
async function readQuestionStatus(
  client: StudentDataClient,
  quizId: string,
): Promise<QuestionStatus[]> {
  const r = await client.call('quiz_question_status', { p_quiz_id: quizId });
  if (r.error) throw new Error(`No se pudo leer tus preguntas (${r.error.message}).`);
  const rows = fromDatabase('quiz_question_status', QUIZ_RPC.quiz_question_status.returns, r.data);
  return rows.map(([questionId, version, attempts, firstCorrect, lastCorrect, everWrong]) => ({
    questionId,
    version,
    attempts,
    firstCorrect,
    lastCorrect,
    everWrong,
  }));
}
