// Tests what a round restored with a new id brings from the round it was saved as.
import { describe, expect, it } from 'vitest';
import { answerChoice, restoreRound, startRound } from '@qv/quiz';
import type { QuestionInfo } from '@qv/quiz';
import { movedAnswers } from '../movedAnswers';

const Q: QuestionInfo[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, options: 3, correct: 0 }));
const BY_ID = new Map(Q.map((q) => [q.id, q]));
const T0 = new Date('2026-12-12T12:00:00Z');

/** A round of a, b, c, d with a, b and c answered, as the database keeps it. */
function saved() {
  let r = startRound(Q, { shuffle: false, shuffleOptions: false, id: 'old', now: T0 });
  for (const q of Q.slice(0, 3)) {
    r = answerChoice(r, q, 0, T0);
    r = { ...r, index: r.index + 1, top: r.top + 1 };
  }
  return JSON.parse(JSON.stringify(r)) as unknown;
}

describe('movedAnswers', () => {
  it('a question removed: each answer kept, from its old place to its new one', () => {
    const without = new Map(BY_ID);
    without.delete('b');
    const round = restoreRound(saved(), without, { id: 'new' })!;
    expect(movedAnswers(saved(), round)).toEqual({
      fromRound: 'old',
      positions: [
        [0, 0],
        [2, 1],
      ],
    });
  });

  it('nothing to move: the same id, no round, no answers, or a saved round that is not one', () => {
    const same = restoreRound(saved(), BY_ID)!;
    expect(movedAnswers(saved(), same)).toBeNull();
    expect(movedAnswers(saved(), null)).toBeNull();
    expect(movedAnswers(null, same)).toBeNull();
    expect(movedAnswers('ronda', same)).toBeNull();
    expect(movedAnswers({ queue: ['a'] }, same)).toBeNull();
    expect(movedAnswers({ id: 'old' }, { ...same, id: 'new' })).toBeNull();
    expect(movedAnswers({ id: 'old', queue: ['z'] }, { ...same, id: 'new' })).toBeNull();
    expect(
      movedAnswers({ id: 'old', queue: ['a'] }, { ...same, id: 'new', answers: [] }),
    ).toBeNull();
  });
});
