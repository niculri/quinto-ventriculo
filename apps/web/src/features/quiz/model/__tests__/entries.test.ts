// Tests of a section's questions by id: what @qv/quiz needs of each and the figure a question of a set shows.
import { describe, expect, it } from 'vitest';
import { SETS_DETAIL } from '../../../../test/fixtures/quizSets';
import { questionIndex } from '../entries';

const index = questionIndex(SETS_DETAIL);

describe('the questions of a section', () => {
  it('say their set to the round, and nothing when they have none', () => {
    expect(index.get('p1')!.info).toMatchObject({ id: 'p1', set: 'par' });
    expect(index.get('x1')!.info).not.toHaveProperty('set');
  });

  it('a question of a set without a figure shows its set’s, as its set shows it', () => {
    const first = index.get('p1')!.question;
    expect(index.get('p2')!.question).toMatchObject({
      figures: first.figures,
      figureBeside: true,
    });
    expect(index.get('t2')!.question.figures).toEqual([]);
    expect(index.get('x2')!.question.figures).toEqual([]);
  });
});
