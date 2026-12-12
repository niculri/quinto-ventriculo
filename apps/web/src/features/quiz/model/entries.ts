// A section's questions by id (a question of a set with its set's figure), with what @qv/quiz needs of each, and what
// a round saves of itself and of an answer.
import type { QuestionInfo, Round } from '@qv/quiz';
import type { QuizGroup, QuizQuestion, QuizSectionDetail } from '@qv/schema';
import type { AnswerInfo, RoundInfo } from '@qv/schema/user';

export interface QuestionEntry {
  question: QuizQuestion;
  info: QuestionInfo;
  group: QuizGroup;
  number: number;
}

/** What @qv/quiz needs of a question: its alternatives and key, or an essay's worth and criteria, and its set. */
function infoOf(question: QuizQuestion): QuestionInfo {
  const own = { id: question.id, ...(question.set ? { set: question.set } : {}) };
  if (question.kind === 'choice') {
    return {
      ...own,
      options: question.options.length,
      correct: question.correct,
      fixedOrder: question.fixedOrder,
    };
  }
  if (question.kind === 'essay') {
    return {
      ...own,
      essay: {
        points: question.points,
        criteria: question.criteria.map((c) => ({ id: c.id, points: c.points })),
      },
    };
  }
  return own;
}

/** A question of a set without figures of its own shows those of the first question of its set that has them. */
function withSetFigures(section: QuizSectionDetail) {
  const shared = new Map<string, QuizQuestion>();
  for (const q of section.groups.flatMap((g) => g.questions)) {
    if (q.set && q.figures.length && !shared.has(q.set)) shared.set(q.set, q);
  }
  return (q: QuizQuestion): QuizQuestion => {
    const from = q.set && !q.figures.length ? shared.get(q.set) : undefined;
    return from ? { ...q, figures: from.figures, figureBeside: from.figureBeside } : q;
  };
}

export function questionIndex(section: QuizSectionDetail): Map<string, QuestionEntry> {
  const map = new Map<string, QuestionEntry>();
  const shown = withSetFigures(section);
  for (const group of section.groups) {
    group.questions.forEach((question, i) => {
      map.set(question.id, {
        question: shown(question),
        group,
        number: i + 1,
        info: infoOf(question),
      });
    });
  }
  return map;
}

export function roundInfo(round: Round): RoundInfo {
  return {
    id: round.id,
    origin: round.origin,
    questionCount: round.queue.length,
    shuffled: round.shuffled,
    shuffleOptions: round.shuffleOptions,
    startedAt: round.startedAt,
    finished: round.finished,
  };
}

/** The answer just given: the one at the round's place, with the version of its question when the section gave it. */
export function answerStep(r: Round, questionVersion?: number): AnswerInfo {
  const a = r.answers.find((x) => x.position === r.index)!;
  return {
    roundId: r.id,
    questionId: a.questionId,
    position: a.position,
    chosen: a.chosen,
    correct: a.correct,
    answeredAt: a.at,
    ...(questionVersion === undefined ? {} : { questionVersion }),
    ...(a.criteria ? { criteria: a.criteria, score: a.score! } : {}),
  };
}
