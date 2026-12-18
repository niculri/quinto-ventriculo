// The user's practice test progress kept in the browser, for the demo, the admin mode and the tests.
import { settle } from '../../../../shared/lib/settle';
import type { QuizRepository } from './port';
import { HISTORY_ANSWERS, HISTORY_ROUNDS, OPEN_ROUNDS, answersOf } from './model';
import type {
  AnswerInfo,
  QuestionStatus,
  QuizHistory,
  QuizStep,
  RoundInfo,
  SavedQuiz,
} from './model';
import { storageKeys } from '../../../../shared/lib/storage';

interface LocalData {
  progress: Record<string, SavedQuiz>;
  rounds: (RoundInfo & {
    quizId: string;
    sectionId: string;
    status: 'active' | 'finished' | 'abandoned';
    /** The last save that changed it (as quiz_rounds.updated_at); absent in what was kept before it had one. */
    updatedAt?: string;
    /** When it was finished (as quiz_rounds.finished_at); absent in what was kept before it had one. */
    finishedAt?: string;
  })[];
  answers: (AnswerInfo & { quizId: string; sectionId: string })[];
}

const later = (a: string, b: string) => Date.parse(b) - Date.parse(a);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** As the Supabase adapter reads quiz_rounds and quiz_answers: the latest first, ties in a fixed order. */
function historyOf(d: LocalData, quizId: string, sectionId: string): QuizHistory {
  const mine = (x: { quizId: string; sectionId: string }) =>
    x.quizId === quizId && x.sectionId === sectionId;
  const answers = d.answers.filter(mine);
  const rounds = d.rounds
    .filter(mine)
    .map((r) => {
      const given = answers.filter((a) => a.roundId === r.id);
      return {
        id: r.id,
        origin: r.origin,
        questionCount: r.questionCount,
        answered: given.length,
        correct: given.filter((a) => a.correct).length,
        status: r.status,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt ?? null,
      };
    })
    .filter((r) => r.answered > 0)
    .sort((a, b) => later(a.startedAt, b.startedAt) || byText(a.id, b.id));
  return {
    rounds: rounds.slice(0, HISTORY_ROUNDS),
    answers: answers
      .sort(
        (a, b) =>
          later(a.answeredAt, b.answeredAt) ||
          byText(a.roundId, b.roundId) ||
          a.position - b.position,
      )
      .slice(0, HISTORY_ANSWERS)
      .map((a) => ({
        roundId: a.roundId,
        questionId: a.questionId,
        position: a.position,
        correct: a.correct,
        answeredAt: a.answeredAt,
        questionVersion: a.questionVersion ?? null,
        ...(a.score === undefined ? {} : { score: a.score }),
      })),
  };
}

/** As quiz_question_status(): per question and version, its answers in the order they were given. */
function statusOf(d: LocalData, quizId: string): QuestionStatus[] {
  const byKey = new Map<string, LocalData['answers']>();
  for (const a of d.answers) {
    if (a.quizId !== quizId) continue;
    const key = JSON.stringify([a.questionId, a.questionVersion ?? null]);
    byKey.set(key, [...(byKey.get(key) ?? []), a]);
  }
  const rows = [...byKey.values()].map((list) => {
    const given = list.sort(
      (a, b) =>
        -later(a.answeredAt, b.answeredAt) ||
        byText(a.roundId, b.roundId) ||
        a.position - b.position,
    );
    return {
      questionId: given[0]!.questionId,
      version: given[0]!.questionVersion ?? null,
      attempts: given.length,
      firstCorrect: given[0]!.correct,
      lastCorrect: given.at(-1)!.correct,
      everWrong: given.some((a) => !a.correct),
    };
  });
  return rows.sort(
    (a, b) => byText(a.questionId, b.questionId) || (a.version ?? 0) - (b.version ?? 0),
  );
}

/** As save_quiz_progress(): only a gymkana's writing mode changes the verdict of an answer it saved, at its station. */
function turnsAround(kept: LocalData['answers'][number], step: QuizStep, ans: AnswerInfo): boolean {
  return (
    kept.quizId.startsWith('gymkana-') &&
    kept.sectionId === 'write' &&
    kept.quizId === step.quizId &&
    kept.sectionId === step.sectionId &&
    kept.questionId === ans.questionId
  );
}

/**
 * As save_quiz_progress(): a restored round's answers go to their new places, if each holds the same question, and
 * never from a round already finished.
 */
function moveAnswers(d: LocalData, step: QuizStep, at: string) {
  const { moved, roundInfo: info } = step;
  const round = step.round as { id?: unknown; queue?: unknown } | null;
  if (!moved || !info || round?.id !== info.id || moved.fromRound === info.id) return;
  if (d.rounds.some((r) => r.id === moved.fromRound && r.status === 'finished')) return;
  const queue = Array.isArray(round.queue) ? (round.queue as unknown[]) : [];
  const mine = (a: LocalData['answers'][number]) =>
    a.quizId === step.quizId && a.sectionId === step.sectionId;
  let count = 0;
  for (const [from, to] of moved.positions) {
    const a = d.answers.find(
      (x) => mine(x) && x.roundId === moved.fromRound && x.position === from,
    );
    const taken = d.answers.some((x) => x.roundId === info.id && x.position === to);
    if (!a || taken || a.questionId !== queue[to]) continue;
    a.roundId = info.id;
    a.position = to;
    count++;
  }
  if (!count) return;
  for (const r of d.rounds) if (r.id === info.id || r.id === moved.fromRound) r.updatedAt = at;
}

/**
 * A new round, and each answer once, in the order given (a gymkana's turned verdict changes it). Each save of one marks
 * its round as changed, as quiz_rounds.updated_at.
 */
function keepRoundAndAnswers(d: LocalData, step: QuizStep, at: string) {
  const info = step.roundInfo;
  if (info && !d.rounds.some((r) => r.id === info.id)) {
    d.rounds.push({
      ...info,
      quizId: step.quizId,
      sectionId: step.sectionId,
      status: 'active',
      updatedAt: at,
    });
  }
  moveAnswers(d, step, at);
  for (const ans of answersOf(step)) {
    const kept = d.answers.find((a) => a.roundId === ans.roundId && a.position === ans.position);
    if (!kept) d.answers.push({ ...ans, quizId: step.quizId, sectionId: step.sectionId });
    else if (turnsAround(kept, step, ans)) kept.correct = ans.correct;
    const r = d.rounds.find((x) => x.id === ans.roundId);
    if (r) r.updatedAt = at;
  }
}

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function localQuizRepository(storage: Storage | null = safeLocalStorage()): QuizRepository {
  const KEY = storageKeys.demo.quiz;
  let memory: LocalData = { progress: {}, rounds: [], answers: [] };
  const read = (): LocalData => {
    if (!storage) return structuredClone(memory);
    try {
      return {
        progress: {},
        rounds: [],
        answers: [],
        ...(JSON.parse(storage.getItem(KEY) ?? 'null') as LocalData | null),
      };
    } catch {
      return { progress: {}, rounds: [], answers: [] };
    }
  };
  const write = (d: LocalData) => {
    memory = d;
    try {
      storage?.setItem(KEY, JSON.stringify(d));
    } catch {
      // stays in memory
    }
  };
  const isObject = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  const roundId = (round: unknown) =>
    round && typeof round === 'object' && typeof (round as { id?: unknown }).id === 'string'
      ? (round as { id: string }).id
      : null;

  return {
    owner: () => 'local',
    load: (quizId) => settle(() => structuredClone(read().progress[quizId] ?? {})),
    save: (step) =>
      settle(() => {
        const d = read();
        const at = new Date().toISOString();
        const quiz = (d.progress[step.quizId] ??= {});
        const before = quiz[step.sectionId];
        const info = step.roundInfo;
        const round = (id: string) => d.rounds.find((r) => r.id === id);
        keepRoundAndAnswers(d, step, at);
        const finished = info?.finished ? round(info.id) : undefined;
        if (finished && finished.status !== 'finished') {
          finished.status = 'finished';
          finished.updatedAt = at;
          finished.finishedAt = at;
        }
        const previous = roundId(before?.round);
        if (previous && previous !== roundId(step.round)) {
          const r = round(previous);
          if (r?.status === 'active') {
            r.status = 'abandoned';
            r.updatedAt = at;
          }
        }
        // As save_quiz_progress(): only an object is a round.
        quiz[step.sectionId] = {
          preferences: step.preferences ?? before?.preferences ?? {},
          round: isObject(step.round) ? step.round : null,
          updatedAt: at,
        };
        write(d);
      }),
    history: (quizId, sectionId) => settle(() => historyOf(read(), quizId, sectionId)),
    questionStatus: (quizId) => settle(() => statusOf(read(), quizId)),
    openRounds: () =>
      settle(() => {
        const d = read();
        return d.rounds
          .filter((r) => r.status === 'active')
          .map((r) => {
            const answers = d.answers.filter((a) => a.roundId === r.id);
            const last =
              r.updatedAt ??
              answers.reduce((t, a) => (a.answeredAt > t ? a.answeredAt : t), r.startedAt);
            return {
              quizId: r.quizId,
              sectionId: r.sectionId,
              answered: answers.length,
              questionCount: r.questionCount,
              updatedAt: last,
            };
          })
          .filter((r) => r.answered > 0)
          .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))
          .slice(0, OPEN_ROUNDS);
      }),
  };
}
