// Tests of a question whose time ran out.
import { describe, expect, it } from 'vitest';
import { answerChoice, next, repeatWrong, restart, score, startRound } from '../round';
import type { QuestionInfo } from '../round';
import { timeOut } from '../timeout';

const Q: QuestionInfo[] = [
  { id: 'a', options: 4, correct: 0 },
  { id: 'b', options: 4, correct: 1 },
];
const BY_ID = new Map(Q.map((q) => [q.id, q]));
const T0 = new Date('2026-11-29T12:00:00Z');

describe('the time ran out', () => {
  const start = () =>
    startRound(Q, { shuffle: false, shuffleOptions: false, seconds: 60, id: 'r', now: T0 });

  it('answers the question with nothing chosen, as wrong', () => {
    const r = timeOut(start(), Q[0]!, T0);
    expect(r.answers).toEqual([
      {
        position: 0,
        questionId: 'a',
        chosen: null,
        correct: false,
        timedOut: true,
        at: T0.toISOString(),
      },
    ]);
    expect(score(r)).toMatchObject({ answered: 1, wrong: 1 });
  });

  it('does nothing to an answered question or to another one', () => {
    const answered = answerChoice(start(), Q[0]!, 0, T0);
    expect(timeOut(answered, Q[0]!, T0)).toBe(answered);
    const r = start();
    expect(timeOut(r, Q[1]!, T0)).toBe(r);
  });

  it('the wrong ones again, and the round again, keep the time', () => {
    const r = next(timeOut(start(), Q[0]!, T0));
    expect(repeatWrong(r, BY_ID)!.queue).toEqual(['a']);
    expect(repeatWrong(r, BY_ID)!.seconds).toBe(60);
    expect(restart(r, BY_ID).seconds).toBe(60);
    expect(startRound(Q, { shuffle: false, shuffleOptions: false }).seconds).toBeUndefined();
  });
});
