// Tests of the questions that go together: their runs, a set completed from one of its questions, and a set's place
// in a queue.
import { describe, expect, it } from 'vitest';
import { runAt, runsOf, withSets } from '../sets';

const ALL = [
  { id: 'a' },
  { id: 'b', set: 's1' },
  { id: 'c', set: 's1' },
  { id: 'd' },
  { id: 'e', set: 's2' },
  { id: 'f', set: 's2' },
  { id: 'g', set: 's2' },
];
const SET = new Map(ALL.map((q) => [q.id, q.set]));
const setOf = (id: string) => SET.get(id);

describe('runs', () => {
  it('puts a set’s consecutive questions together and every other one alone', () => {
    expect(runsOf(ALL, (q) => q.set).map((r) => r.map((q) => q.id))).toEqual([
      ['a'],
      ['b', 'c'],
      ['d'],
      ['e', 'f', 'g'],
    ]);
  });

  it('keeps apart the questions of a set that are not consecutive', () => {
    expect(runsOf(['b', 'a', 'c'], setOf)).toEqual([['b'], ['a'], ['c']]);
  });
});

describe('a set completed', () => {
  it('brings the rest of each one’s set, in the test’s order, at the place of its first one', () => {
    expect(withSets(['d', 'c'], ALL)).toEqual(['d', 'b', 'c']);
    expect(withSets(['f', 'a'], ALL)).toEqual(['e', 'f', 'g', 'a']);
  });

  it('takes each question once, and keeps the ids it does not know', () => {
    expect(withSets(['b', 'c', 'b', 'x'], ALL)).toEqual(['b', 'c', 'x']);
  });
});

describe('a set in a queue', () => {
  const queue = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  it('a question without a set is a run of its own', () => {
    expect(runAt(queue, 0, setOf)).toEqual({ opens: true, length: 1 });
  });

  it('a set’s first question opens it; from a later one, what is left of it', () => {
    expect(runAt(queue, 1, setOf)).toEqual({ opens: true, length: 2 });
    expect(runAt(queue, 5, setOf)).toEqual({ opens: false, length: 2 });
    expect(runAt(['e', 'f'], 0, setOf)).toEqual({ opens: true, length: 2 });
  });
});
