// The user's practice test progress in the users database (round and cover choices per section, rounds and answers).
// A step sent as the page hides goes by fetch with `keepalive`, with the token kept from the session's last change.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { QUIZ_RPC, QuizAnswerRow, QuizRoundRow } from '@qv/schema/user';
import { fromDatabase, toJson } from '../../../../shared/lib/json';
import type { QuizRepository } from './port';
import {
  HISTORY_ANSWERS,
  HISTORY_ROUNDS,
  OPEN_ROUNDS,
  StepRefusedError,
  keepaliveBody,
} from './model';
import type { QuestionStatus, QuizHistory, SavedQuiz } from './model';

type Client = SupabaseClient<Database>;
type Functions = Database['public']['Functions'];

const RoundRows = QuizRoundRow.array();
const AnswerRows = QuizAnswerRow.array();
const iso = (at: string) => new Date(at).toISOString();

/** A reply about the request itself; a 401 (a token that could not be renewed), 408 or 429 can go well later. */
const refused = (status: number) =>
  status >= 400 && status < 500 && ![401, 408, 429].includes(status);

/** The rows of a read: PostgREST sends `[]` when nothing matched, and a response with no body reads the same. */
const rowsOf = <T>(data: T[] | null): T[] => data ?? [];

const saveFailure = (status: number, detail: string) => {
  const message = `No se pudo guardar tu avance (${detail}).`;
  return refused(status) ? new StepRefusedError(message) : new Error(message);
};

/** Follows the session: its token, for what is sent as the page hides, and whose progress it is. */
function sessionOf(client: Client) {
  const current = { token: null as string | null, user: null as string | null };
  client.auth.onAuthStateChange((_event, session) => {
    current.token = session?.access_token ?? null;
    current.user = session?.user.id ?? null;
  });
  return current;
}

/** Without `project`, a step sent as the page hides goes as any other. */
export function supabaseQuizRepository(
  client: Client,
  project?: { url: string; key: string },
): QuizRepository {
  const session = sessionOf(client);
  const fn = 'save_quiz_progress' satisfies keyof Functions;
  return {
    owner: () => session.user,
    async load(quizId) {
      const r = await client
        .from('quiz_progress')
        .select('section_id, preferences, round, updated_at')
        .eq('quiz_id', quizId);
      if (r.error) throw new Error(`No se pudo leer tu avance (${r.error.message}).`);
      const out: SavedQuiz = {};
      for (const row of rowsOf(r.data)) {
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
      const args: Functions['save_quiz_progress']['Args'] = { p: toJson(step) };
      const body = options.keepalive ? keepaliveBody(args) : null;
      if (body !== null && project && session.token) {
        const r = await fetch(`${project.url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
          method: 'POST',
          keepalive: true,
          headers: {
            apikey: project.key,
            Authorization: `Bearer ${session.token}`,
            'Content-Type': 'application/json',
          },
          body,
        });
        if (!r.ok) throw saveFailure(r.status, String(r.status));
        return;
      }
      const r = await client.rpc(fn, args);
      if (r.error) throw saveFailure(r.status, r.error.message);
    },
    async openRounds() {
      const r = await client
        .from('quiz_rounds')
        .select('quiz_id, section_id, answered, question_count, updated_at')
        .eq('status', 'active')
        .gt('answered', 0)
        .order('updated_at', { ascending: false })
        .limit(OPEN_ROUNDS);
      if (r.error) throw new Error(`No se pudo leer tus tests (${r.error.message}).`);
      return rowsOf(r.data).map((x) => ({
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
  client: Client,
  quizId: string,
  sectionId: string,
): Promise<QuizHistory> {
  const [rounds, answers] = await Promise.all([
    client
      .from('quiz_rounds')
      .select('id, origin, question_count, answered, correct, status, started_at, finished_at')
      .eq('quiz_id', quizId)
      .eq('section_id', sectionId)
      .gt('answered', 0)
      .order('started_at', { ascending: false })
      .order('id')
      .limit(HISTORY_ROUNDS),
    client
      .from('quiz_answers')
      .select('round_id, question_id, position, correct, answered_at, question_version, score')
      .eq('quiz_id', quizId)
      .eq('section_id', sectionId)
      .order('answered_at', { ascending: false })
      .order('round_id')
      .order('position')
      .limit(HISTORY_ANSWERS),
  ]);
  const error = rounds.error ?? answers.error;
  if (error) throw new Error(`No se pudo leer tus rondas (${error.message}).`);
  return {
    rounds: fromDatabase('quiz_rounds', RoundRows, rowsOf(rounds.data)).map((r) => ({
      id: r.id,
      origin: r.origin,
      questionCount: r.question_count,
      answered: r.answered,
      correct: r.correct,
      status: r.status,
      startedAt: iso(r.started_at),
      finishedAt: r.finished_at === null ? null : iso(r.finished_at),
    })),
    answers: fromDatabase('quiz_answers', AnswerRows, rowsOf(answers.data)).map((a) => ({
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
async function readQuestionStatus(client: Client, quizId: string): Promise<QuestionStatus[]> {
  const r = await client.rpc('quiz_question_status', { p_quiz_id: quizId });
  if (r.error) throw new Error(`No se pudo leer tus preguntas (${r.error.message}).`);
  const rows = fromDatabase(
    'quiz_question_status',
    QUIZ_RPC.quiz_question_status.returns,
    r.data ?? [],
  );
  return rows.map(([questionId, version, attempts, firstCorrect, lastCorrect, everWrong]) => ({
    questionId,
    version,
    attempts,
    firstCorrect,
    lastCorrect,
    everWrong,
  }));
}
