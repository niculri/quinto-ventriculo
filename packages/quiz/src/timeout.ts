// The time for a question ran out: it stays without an answer, counts as wrong and shows its explanation.
import { currentQuestionId, isAnswered } from './round';
import type { QuestionInfo, Round, RoundAnswer } from './round';

export function timeOut(round: Round, question: QuestionInfo, now: Date = new Date()): Round {
  if (round.screen !== 'question' || currentQuestionId(round) !== question.id) return round;
  if (isAnswered(round)) return round;
  const answer: RoundAnswer = {
    position: round.index,
    questionId: question.id,
    chosen: null,
    correct: false,
    timedOut: true,
    at: now.toISOString(),
  };
  return { ...round, answers: [...round.answers, answer] };
}
