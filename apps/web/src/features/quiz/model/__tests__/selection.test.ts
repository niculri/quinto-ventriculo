// Tests of the cover's arithmetic: the questions that pass every filter and what each switch adds.
import { describe, expect, it } from 'vitest';
import { restorePreferences } from '@qv/quiz';
import { WEEKS_DETAIL } from '../../../../test/fixtures/quizWeeks';
import { chosenIds, countable, groupCounts, unitCounts } from '../selection';

const all = restorePreferences(null, ['c25', 'c24'], ['s09', 's10', 's11']);
const seen = new Map([
  ['a1', { seen: true, everWrong: true, lastWrong: true }],
  ['b2', { seen: true, everWrong: true, lastWrong: false }],
  ['a3', { seen: true, everWrong: false, lastWrong: false }],
]);

describe('the questions of the cover', () => {
  it('all of them, in the order of the test', () => {
    expect(chosenIds(WEEKS_DETAIL, all, null)).toEqual([
      'a1',
      'a2',
      'a3',
      'a4',
      'b1',
      'b2',
      'b3',
      'b4',
    ]);
  });

  it('a group, a week and «Cuáles» together', () => {
    const p = { ...all, groups: ['c25'], units: ['s09', 's10'] };
    expect(chosenIds(WEEKS_DETAIL, p, seen)).toEqual(['a1', 'a2', 'a3']);
    expect(chosenIds(WEEKS_DETAIL, { ...p, only: 'unseen' }, seen)).toEqual(['a2']);
    expect(chosenIds(WEEKS_DETAIL, { ...all, only: 'wrong' }, seen)).toEqual(['a1', 'b2']);
    expect(chosenIds(WEEKS_DETAIL, { ...all, only: 'wrongLast' }, seen)).toEqual(['a1']);
  });

  it('each switch counts with the other filters, not its own', () => {
    const p = { ...all, groups: ['c25'], units: ['s09'], only: 'unseen' as const };
    expect(groupCounts(WEEKS_DETAIL, p, seen)).toEqual(
      new Map([
        ['c25', 1],
        ['c24', 1],
      ]),
    );
    const units = unitCounts(WEEKS_DETAIL, p, seen);
    expect(units.within).toEqual(
      new Map([
        ['s09', 1],
        ['s11', 1],
      ]),
    );
    expect(units.totals).toEqual(
      new Map([
        ['s09', 3],
        ['s10', 3],
        ['s11', 2],
      ]),
    );
  });

  it('«Cuáles» other than all needs what the student did', () => {
    expect(countable(all, null)).toBe(true);
    expect(countable({ ...all, only: 'unseen' }, null)).toBe(false);
    expect(countable({ ...all, only: 'unseen' }, seen)).toBe(true);
  });
});
