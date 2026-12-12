// Tests of restoring saved rounds against the questions of today, and of round summaries.
import { describe, expect, it } from 'vitest';
import {
  answerChoice,
  currentQuestionId,
  finish,
  next,
  restoreRound,
  skip,
  selfAssess,
  startRound,
  toCover,
} from '..';
import type { QuestionInfo, Round } from '..';
import { back, seededRandom } from '../round';
import { summarize } from '../state';
import { timeOut } from '../timeout';

const Q: QuestionInfo[] = [
  { id: 'a', options: 4, correct: 0 },
  { id: 'b', options: 4, correct: 2 },
  { id: 'c' },
  { id: 'd', options: 3, correct: 1, fixedOrder: true },
];
const BY_ID = new Map(Q.map((q) => [q.id, q]));
const T0 = new Date('2026-11-01T12:00:00Z');

function halfway(): Round {
  let r = startRound(Q, {
    shuffle: true,
    shuffleOptions: true,
    random: seededRandom(7),
    id: 'r',
    now: T0,
  });
  for (let i = 0; i < 2; i++) {
    const q = BY_ID.get(currentQuestionId(r))!;
    r = next(
      q.options
        ? answerChoice(r, q, (q.correct! + i) % q.options, T0)
        : selfAssess(r, q, i === 0, T0),
    );
  }
  return r;
}

const roundTrip = (r: unknown) => JSON.parse(JSON.stringify(r)) as unknown;

describe('saving and continuing a round', () => {
  it('a round read back is the same round', () => {
    const r = halfway();
    expect(restoreRound(roundTrip(r), BY_ID)).toEqual(r);
    const covered = toCover(back(r));
    expect(restoreRound(roundTrip(covered), BY_ID)).toEqual(covered);
    const done = finish(r);
    expect(restoreRound(roundTrip(done), BY_ID)).toEqual(done);
  });

  it('a round with a skipped question reads back the same (its new order, its answers)', () => {
    const r = skip(halfway());
    expect(r.queue.at(-1)).toBe(halfway().queue[2]);
    const read = restoreRound(roundTrip(r), BY_ID)!;
    expect(read).toEqual(r);
    expect(read.id).toBe(r.id);
    expect(summarize(read, T0)).toEqual(summarize(r, T0));
  });

  it('the same order of the alternatives after reloading', () => {
    const r = halfway();
    const back2 = restoreRound(roundTrip(r), BY_ID)!;
    expect(back2.orders).toEqual(r.orders);
  });

  it('not a round: null', () => {
    for (const raw of [
      null,
      3,
      'x',
      [],
      {},
      { version: 2, queue: ['a'] },
      { version: 1, queue: [] },
    ]) {
      expect(restoreRound(raw, BY_ID)).toBeNull();
    }
    expect(restoreRound({ version: 1, queue: ['a', 4] }, BY_ID)).toBeNull();
  });

  describe('a question of the round is gone (the author took it out)', () => {
    function onC(): Round {
      let r = startRound(Q, { shuffle: false, shuffleOptions: false, id: 'r', now: T0 });
      r = next(answerChoice(r, Q[0]!, 0, T0));
      r = next(answerChoice(r, Q[1]!, 0, T0));
      return r;
    }
    const without = (...ids: string[]) => {
      const m = new Map(BY_ID);
      for (const id of ids) m.delete(id);
      return m;
    };

    it('the round goes on without it and keeps the other answers', () => {
      const r = restoreRound(roundTrip(onC()), without('b'), { id: 'r2' })!;
      expect(r).not.toBeNull();
      expect(r.queue).toEqual(['a', 'c', 'd']);
      expect(r.answers).toEqual([expect.objectContaining({ position: 0, questionId: 'a' })]);
      expect(currentQuestionId(r)).toBe('c');
      expect([r.index, r.top]).toEqual([1, 1]);
      expect(r.id).toBe('r2');
      expect(r.startedAt).toBe(T0.toISOString());
    });

    it('the one on screen is gone: the next one comes', () => {
      const r = restoreRound(roundTrip(onC()), without('c'), { id: 'r2' })!;
      expect(r.queue).toEqual(['a', 'b', 'd']);
      expect(r.answers.map((a) => [a.position, a.questionId])).toEqual([
        [0, 'a'],
        [1, 'b'],
      ]);
      expect(currentQuestionId(r)).toBe('d');
      expect([r.index, r.top]).toEqual([2, 2]);
    });

    it('reading back an answered one, and the last one is gone: what is left still fits', () => {
      let r = onC();
      r = next(selfAssess(r, Q[2]!, true, T0));
      r = back(back(r));
      const restored = restoreRound(roundTrip(r), without('d'), { id: 'r2' })!;
      expect(restored.queue).toEqual(['a', 'b', 'c']);
      expect(restored.answers).toHaveLength(3);
      expect([restored.index, restored.top]).toEqual([1, 2]);
      expect(currentQuestionId(restored)).toBe('b');
    });

    it('the orders of the alternatives stay with their questions', () => {
      let r = startRound(Q, {
        shuffle: false,
        shuffleOptions: true,
        random: seededRandom(3),
        id: 'r',
      });
      r = next(answerChoice(r, Q[0]!, 0, T0));
      const restored = restoreRound(roundTrip(r), without('a'))!;
      expect(restored.orders).toEqual(r.orders.slice(1));
      expect(restored.id).not.toBe('r');
    });

    it('a finished round keeps its id: it takes no more answers, and a new id would leave an empty round in the history', () => {
      let r = onC();
      r = finish(next(selfAssess(r, Q[2]!, true, T0)));
      const restored = restoreRound(roundTrip(r), without('b'), { id: 'r2' })!;
      expect(restored).toMatchObject({ id: 'r', finished: true, screen: 'results' });
      expect(restored.queue).toEqual(['a', 'c', 'd']);
      expect(restored.answers.map((a) => [a.position, a.questionId])).toEqual([
        [0, 'a'],
        [1, 'c'],
      ]);
      const odd = { ...(roundTrip(r) as Record<string, unknown>), screen: 'question' };
      expect(restoreRound(odd, without('b'))).toMatchObject({ id: 'r', screen: 'results' });
    });

    it('every question of the round is gone: nothing to continue', () => {
      expect(restoreRound(roundTrip(onC()), without('a', 'b', 'c', 'd'))).toBeNull();
    });
  });

  it('a question added to the test does not touch a saved round', () => {
    const r = halfway();
    const more = new Map(BY_ID).set('z', { id: 'z', options: 2, correct: 0 });
    expect(restoreRound(roundTrip(r), more)).toEqual(r);
  });

  it('the key fixed by the author: the saved answer keeps the verdict it got, as the database counted it', () => {
    let r = startRound(Q, { shuffle: false, shuffleOptions: false, id: 'r', now: T0 });
    r = answerChoice(r, Q[0]!, 1, T0);
    expect(r.answers[0]!.correct).toBe(false);
    const fixed = new Map(BY_ID).set('a', { id: 'a', options: 4, correct: 1 });
    expect(restoreRound(roundTrip(r), fixed)!.answers[0]!.correct).toBe(false);
  });

  it('a saved choice without its verdict is judged with today’s key', () => {
    let r = startRound(Q, { shuffle: false, shuffleOptions: false, id: 'r', now: T0 });
    r = answerChoice(r, Q[0]!, 1, T0);
    const raw = roundTrip(r) as { answers: Record<string, unknown>[] };
    delete raw.answers[0]!.correct;
    const fixed = new Map(BY_ID).set('a', { id: 'a', options: 4, correct: 1 });
    expect(restoreRound(raw, fixed)!.answers[0]!.correct).toBe(true);
  });

  it('a question with fewer alternatives now: its order goes back to the original, a chosen one out of range goes', () => {
    let r = startRound(Q, {
      shuffle: false,
      shuffleOptions: true,
      random: seededRandom(1),
      id: 'r',
      now: T0,
    });
    r = answerChoice(r, Q[0]!, 3, T0);
    const fewer = new Map(BY_ID).set('a', { id: 'a', options: 3, correct: 0 });
    const back2 = restoreRound(roundTrip(r), fewer)!;
    expect(back2.orders[0]).toBeNull();
    expect(back2.answers).toEqual([]);
  });

  it('positions out of range are clamped and answers that do not fit are dropped', () => {
    const r = halfway();
    const raw = roundTrip(r) as Record<string, unknown>;
    raw.top = 99;
    raw.index = -4;
    raw.answers = [
      ...(raw.answers as unknown[]),
      { position: 0, questionId: r.queue[0], chosen: 0, correct: true },
      { position: 3, questionId: 'zzz', chosen: 0 },
      { position: 'x' },
      'nope',
    ];
    raw.orders = 'broken';
    raw.screen = 'nowhere';
    const back2 = restoreRound(raw, BY_ID)!;
    expect(back2.top).toBe(3);
    expect(back2.index).toBe(0);
    expect(back2.answers).toHaveLength(2);
    expect(back2.orders.every((o) => o === null)).toBe(true);
    expect(back2.screen).toBe('cover');
  });

  it('a short answer keeps whether the user knew it; a choice without a valid alternative goes', () => {
    const raw = {
      version: 1,
      id: 'r',
      queue: ['c', 'a'],
      index: 1,
      top: 1,
      answers: [
        { position: 0, questionId: 'c', chosen: null, correct: true, at: T0.toISOString() },
        { position: 1, questionId: 'a', chosen: 'A', correct: true },
      ],
      screen: 'question',
      finished: false,
    };
    const r = restoreRound(raw, BY_ID)!;
    expect(r.answers).toEqual([
      { position: 0, questionId: 'c', chosen: null, correct: true, at: T0.toISOString() },
    ]);
  });

  it('«results» without being finished is a cover; an order that is not a permutation is dropped', () => {
    const r = halfway();
    const raw = roundTrip(r) as Record<string, unknown>;
    raw.screen = 'results';
    raw.finished = false;
    raw.orders = (raw.orders as unknown[]).map((o) => (Array.isArray(o) ? o.map(() => 0) : o));
    const back2 = restoreRound(raw, BY_ID)!;
    expect(back2.screen).toBe('cover');
    expect(back2.orders.every((o) => o === null)).toBe(true);
  });
});

describe('what a saved round says twice or beyond what it has', () => {
  const saved = (over: Record<string, unknown>) => ({
    version: 1,
    id: 'r',
    queue: ['a', 'b', 'c'],
    index: 0,
    top: 2,
    finished: false,
    screen: 'question',
    ...over,
  });
  const answer = (position: number, chosen: number, questionId = ['a', 'b', 'c'][position]) => ({
    position,
    questionId,
    chosen,
    correct: false,
    at: T0.toISOString(),
  });

  it('two answers for one position are one: the first stays', () => {
    const r = restoreRound(saved({ answers: [answer(0, 1), answer(0, 3)] }), BY_ID)!;
    expect(r.answers).toHaveLength(1);
    expect(r.answers[0]).toMatchObject({ position: 0, chosen: 1 });
  });

  it('an order that names an alternative the question does not have is dropped', () => {
    const q = new Map([['a', { id: 'a', options: 2, correct: 0 }]]);
    const read = (order: number[]) =>
      restoreRound(saved({ queue: ['a'], top: 0, orders: [order] }), q)!.orders[0];
    expect(read([1, 0])).toEqual([1, 0]);
    expect(read([0, 2])).toBeNull();
  });

  it('an order for a question with a single alternative is dropped: there is nothing to shuffle', () => {
    const q = new Map([['a', { id: 'a', options: 1, correct: 0 }]]);
    expect(restoreRound(saved({ queue: ['a'], top: 0, orders: [[0]] }), q)!.orders[0]).toBeNull();
  });

  it('the question on screen is the last one that is left when the farthest one reached was taken out', () => {
    const without = new Map(BY_ID);
    without.delete('c');
    const r = restoreRound(saved({ index: 2, top: 2 }), without)!;
    expect(r.queue).toEqual(['a', 'b']);
    expect(r).toMatchObject({ index: 1, top: 1 });
  });
});

describe('the history of a round', () => {
  it('counts answered, right and wrong; the end only when finished', () => {
    const r = halfway();
    expect(summarize(r, T0)).toEqual({
      id: 'r',
      startedAt: T0.toISOString(),
      finishedAt: null,
      total: 4,
      answered: 2,
      correct: 1,
      wrong: 1,
      finished: false,
    });
    expect(summarize(finish(r), T0)).toMatchObject({
      finishedAt: T0.toISOString(),
      finished: true,
    });
  });
});

describe('what a saved round is missing or has wrong', () => {
  const saved = () => roundTrip(halfway()) as Record<string, unknown>;
  const read = (over: Record<string, unknown>) => restoreRound({ ...saved(), ...over }, BY_ID)!;

  it('a round with no list of answers has none, and one whose list is not a list too', () => {
    expect(read({ answers: undefined }).answers).toEqual([]);
    expect(read({ answers: 'x' }).answers).toEqual([]);
  });

  it('an answer without a time takes the epoch, and one with a time keeps it', () => {
    const answer = (position: number, at: unknown) => {
      const id = halfway().queue[position]!;
      const body = BY_ID.get(id)!.options ? { chosen: 0 } : { chosen: null, correct: true };
      return { position, questionId: id, correct: true, ...body, at };
    };
    const answers = [answer(0, 7), answer(1, '2026-11-02T00:00:00.000Z')];
    const r = read({ answers, finished: false });
    expect(r.answers.map((a) => a.at)).toEqual([
      '1970-01-01T00:00:00.000Z',
      '2026-11-02T00:00:00.000Z',
    ]);
  });

  it('a round without a valid id or start time gets neutral ones, and the origin falls back to the cover', () => {
    const r = read({ id: '', startedAt: 5, origin: 'somewhere' });
    expect(r).toMatchObject({
      id: '00000000-0000-4000-8000-000000000000',
      startedAt: '1970-01-01T00:00:00.000Z',
      origin: 'cover',
    });
    expect(read({ id: 7 }).id).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('positions that are not numbers are taken as the start, and fractions are cut', () => {
    const r = read({ top: 'x', index: Number.NaN });
    expect([r.top, r.index]).toEqual([0, 0]);
    expect(read({ top: 1.9, index: 0 }).top).toBe(1);
  });

  it('a short-answer question with a chosen alternative, or without a boolean, drops the answer', () => {
    const short = BY_ID.get('c')!;
    const queue = ['c'];
    const answers = (a: object) => [
      { position: 0, questionId: 'c', at: '2026-11-02T00:00:00.000Z', ...a },
    ];
    const base = {
      version: 1,
      queue,
      index: 0,
      top: 0,
      screen: 'question',
      orders: [null],
      finished: false,
    };
    const restore = (a: object) =>
      restoreRound({ ...base, answers: answers(a) }, new Map([['c', short]]))!;
    expect(restore({ chosen: 0, correct: true }).answers).toEqual([]);
    expect(restore({ chosen: null, correct: 'yes' }).answers).toEqual([]);
    expect(restore({ chosen: null, correct: false }).answers).toMatchObject([
      { chosen: null, correct: false },
    ]);
  });

  it('an order that is not a list is dropped, and a list that is a permutation of another size too', () => {
    const r = read({ orders: ['x', [0, 1, 2]] });
    expect(r.orders[0]).toBeNull();
    expect(r.orders[1]).toBeNull();
  });

  it('an unknown screen is the cover, and a finished round at «question» stays so unless a question was removed', () => {
    expect(read({ screen: 'settings' }).screen).toBe('cover');
    expect(read({ screen: 'question', finished: true }).screen).toBe('question');
  });
});

describe('an order saved for a question that has no alternatives', () => {
  it('is dropped', () => {
    const r = roundTrip(halfway()) as { queue: string[]; orders: unknown[] };
    const at = r.queue.indexOf('c');
    r.orders[at] = [0, 1];
    expect(restoreRound(r, BY_ID)!.orders[at]).toBeNull();
  });
});

describe('a round with a time for each question', () => {
  it('keeps its time and a question whose time ran out after reloading', () => {
    let r = startRound(Q, { shuffle: false, shuffleOptions: false, seconds: 60, id: 'r', now: T0 });
    r = next(timeOut(r, Q[0]!, T0));
    r = timeOut(r, Q[1]!, T0);
    const back = restoreRound(roundTrip(r), BY_ID)!;
    expect(back.seconds).toBe(60);
    expect(back.answers).toEqual([
      {
        position: 0,
        questionId: 'a',
        chosen: null,
        correct: false,
        timedOut: true,
        at: T0.toISOString(),
      },
      {
        position: 1,
        questionId: 'b',
        chosen: null,
        correct: false,
        timedOut: true,
        at: T0.toISOString(),
      },
    ]);
  });

  it('a short question whose time ran out also stays without an answer', () => {
    let r = startRound([Q[2]!], { shuffle: false, shuffleOptions: false, id: 'r', now: T0 });
    r = timeOut(r, Q[2]!, T0);
    expect(restoreRound(roundTrip(r), BY_ID)!.answers[0]).toMatchObject({
      timedOut: true,
      correct: false,
    });
  });

  it('a time the cover does not offer is dropped, and a choice question without a choice is not taken', () => {
    const r = roundTrip({
      ...startRound(Q, { shuffle: false, shuffleOptions: false, id: 'r', now: T0 }),
      seconds: 7,
    });
    expect(restoreRound(r, BY_ID)!.seconds).toBeUndefined();
    const raw = roundTrip({
      ...startRound(Q, { shuffle: false, shuffleOptions: false, id: 'r', now: T0 }),
      answers: [
        { position: 0, questionId: 'a', chosen: null, correct: false, at: T0.toISOString() },
      ],
    });
    expect(restoreRound(raw, BY_ID)!.answers).toEqual([]);
  });
});
