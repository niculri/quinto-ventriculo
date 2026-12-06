// Tests what one can do with an essay on screen: a draft is committed as such and never as a step; marking needs the
// rubric shown; confirming needs an essay not yet answered.
import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { answerEssay, draftOf, editDraft, startRound } from '@qv/quiz';
import { ESSAY_DETAIL } from '../../../../test/fixtures/quiz';
import { questionIndex } from '../entries';
import { essayActions } from '../essayActions';
import type { Commit } from '../essayActions';

const entries = questionIndex(ESSAY_DETAIL);
const essay = entries.get('E-02')!;
const choice = entries.get('C-01')!;
/** A commit that keeps what it was given. */
const spy = (): Mock<Commit> => vi.fn<Commit>();
const round = startRound([essay.info, choice.info], { shuffle: false, shuffleOptions: false });

describe('essayActions', () => {
  it('a draft is only a draft: no answer goes with it', () => {
    const commit = spy();
    essayActions(commit, round, essay).draft({ text: 'Hola' });
    expect(commit).toHaveBeenCalledWith(expect.anything(), { draft: true });
    expect(draftOf(commit.mock.calls[0]![0]!).text).toBe('Hola');
    essayActions(commit, null, essay).draft({ text: 'x' });
    essayActions(commit, round, null).draft({ text: 'x' });
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('marks a criterion only with the rubric shown and before answering, and unmarks it', () => {
    const commit = spy();
    essayActions(commit, round, essay).toggleCriterion('uso');
    expect(commit).not.toHaveBeenCalled();
    const shown = editDraft(round, essay.info, { revealed: true, criteria: ['uso'] });
    essayActions(commit, shown, essay).toggleCriterion('enlace');
    essayActions(commit, shown, essay).toggleCriterion('uso');
    expect(commit.mock.calls.map((c) => draftOf(c[0]!).criteria)).toEqual([['uso', 'enlace'], []]);
    essayActions(commit, answerEssay(shown, essay.info, []), essay).toggleCriterion('uso');
    essayActions(commit, null, essay).toggleCriterion('uso');
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it('confirms the criteria marked as its answer, once, and only for an essay', () => {
    const commit = spy();
    const shown = editDraft(round, essay.info, { revealed: true, criteria: ['enlace'] });
    essayActions(commit, shown, essay).answerEssay();
    expect(commit.mock.calls[0]![1]!.answer).toMatchObject({ criteria: ['enlace'], score: 0.5 });
    essayActions(commit, answerEssay(shown, essay.info, []), essay).answerEssay();
    essayActions(commit, round, choice).answerEssay();
    essayActions(commit, null, essay).answerEssay();
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
