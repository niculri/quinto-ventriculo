// Tests of the cover's choices: their defaults, what a saved one keeps and what it drops, and the chosen questions.
import { describe, expect, it } from 'vitest';
import { restorePreferences, selectQuestions } from '../preferences';

const DEFAULTS = {
  units: [],
  count: 0,
  only: 'all',
  seconds: 0,
  shuffle: false,
  shuffleOptions: false,
};

describe('preferences of the cover', () => {
  it('defaults: every group and week, all the questions, no time, nothing shuffled', () => {
    expect(restorePreferences(null, ['01', '02'])).toEqual({ ...DEFAULTS, groups: ['01', '02'] });
    expect(restorePreferences(undefined, ['01'], ['s09', 's10']).units).toEqual(['s09', 's10']);
  });

  it('keeps the saved ones; groups that no longer exist go, and none left means all', () => {
    expect(
      restorePreferences({ groups: ['02', 'x'], shuffle: true, shuffleOptions: true }, [
        '01',
        '02',
      ]),
    ).toEqual({ ...DEFAULTS, groups: ['02'], shuffle: true, shuffleOptions: true });
    expect(restorePreferences({ groups: ['x'] }, ['01', '02']).groups).toEqual(['01', '02']);
    expect(restorePreferences({ groups: 'nope', shuffle: 'yes' }, ['01']).shuffle).toBe(false);
  });

  it('keeps the order of the groups, not the order they were chosen in', () => {
    expect(restorePreferences({ groups: ['03', '01'] }, ['01', '02', '03']).groups).toEqual([
      '01',
      '03',
    ]);
  });

  it('keeps how many, which ones, the time and the weeks the cover offers', () => {
    expect(
      restorePreferences(
        { groups: ['01'], units: ['s10'], count: 20, only: 'unseen', seconds: 90 },
        ['01'],
        ['s09', 's10'],
      ),
    ).toEqual({
      ...DEFAULTS,
      groups: ['01'],
      units: ['s10'],
      count: 20,
      only: 'unseen',
      seconds: 90,
    });
  });

  it('what it does not offer goes back to its default: what was saved before these choices still opens', () => {
    expect(
      restorePreferences(
        { groups: ['01'], units: ['x'], count: 15, only: 'later', seconds: '60' },
        ['01'],
        ['s09'],
      ),
    ).toEqual({ ...DEFAULTS, groups: ['01'], units: ['s09'] });
  });

  it('selects the questions of the chosen groups, in the order of the groups', () => {
    const groups = [
      { id: '01', questions: [1, 2] },
      { id: '02', questions: [3] },
      { id: '03', questions: [4, 5] },
    ];
    expect(selectQuestions(groups, ['03', '01'])).toEqual([1, 2, 4, 5]);
    expect(selectQuestions(groups, [])).toEqual([]);
  });
});
