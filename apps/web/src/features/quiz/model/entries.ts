// A section's questions by id, with what @qv/quiz needs of each, and what a round saves of itself and of an answer.
import type { QuestionInfo, Round } from '@qv/quiz';
import type { QuizGroup, QuizQuestion, QuizSectionDetail } from '@qv/schema';
import type { AnswerInfo, RoundInfo } from '@qv/schema/user';

export interface QuestionEntry {
  question: QuizQuestion;
  info: QuestionInfo;
  group: QuizGroup;
  number: number;
}

/** What @qv/quiz needs of a question: its alternatives and key, or an essay's worth and criteria. */
function infoOf(question: QuizQuestion): QuestionInfo {
  if (question.kind === 'choice') {
    return {
      id: question.id,
      options: question.options.length,
      correct: question.correct,
      fixedOrder: question.fixedOrder,
    };
  }
  if (question.kind === 'essay') {
    return {
      id: question.id,
      essay: {
        points: question.points,
        criteria: question.criteria.map((c) => ({ id: c.id, points: c.points })),
      },
    };
  }
  return { id: question.id };
}

export function questionIndex(section: QuizSectionDetail): Map<string, QuestionEntry> {
  const map = new Map<string, QuestionEntry>();
  for (const group of section.groups) {
    group.questions.forEach((question, i) => {
      map.set(question.id, {
        question,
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
