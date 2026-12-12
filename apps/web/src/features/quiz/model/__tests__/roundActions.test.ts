// Tests what each action of a test's section commits: a step of the round with what it saves, or nothing when it does
// not apply (no round, no question, an answer already given, no questions or no wrong ones).
import { describe, expect, it, vi } from 'vitest';
import { answerChoice, next } from '@qv/quiz';
import type { Preferences, Round } from '@qv/quiz';
import { QUIZ_SECTIONS } from '../../../../test/fixtures/quiz';
import { SETS_DETAIL } from '../../../../test/fixtures/quizSets';
import { questionIndex } from '../entries';
import { roundActions } from '../roundActions';
import type { Commit } from '../roundActions';
import type { Records } from '../selection';

const section = QUIZ_SECTIONS.pautas!;
const index = questionIndex(section);
const infos = new Map([...index].map(([id, e]) => [id, e.info]));
const all: Preferences = {
  groups: ['01', '02'],
  units: [],
  count: 0,
  only: 'all',
  kind: 'all',
  seconds: 0,
  shuffle: false,
  shuffleOptions: false,
};

function actions(
  round: Round | null,
  current = round ? index.get(round.queue[round.index]!) : null,
  records: Records = null,
) {
  const commit = vi.fn<Commit>();
  const retry = vi.fn();
  const a = roundActions({
    commit,
    choose: () => undefined,
    current,
    infos,
    shuffle: false,
    round,
    saver: { retry },
    section,
    records,
    random: () => 0.5,
  });
  return { a, commit, retry };
}

/** A round started from the cover with every group, in order. */
function started(): Round {
  const { a, commit } = actions(null);
  a.start(all);
  return commit.mock.calls[0]![0]!;
}

describe('roundActions', () => {
  it('starting takes the chosen groups’ questions, in order, and saves the choice', () => {
    const { a, commit } = actions(null);
    a.start({ ...all, groups: ['02'] });
    const [round, extra] = commit.mock.calls[0]!;
    expect(round?.queue).toEqual(['A-p04-36']);
    expect(extra).toEqual({ preferences: { ...all, groups: ['02'] } });
    expect(started().queue).toEqual(['D-p01-03', 'D-p02-04', 'A-p04-36']);
  });

  it('with fewer than all, a sample in the order of the test; «Cuáles» and the time go into the round', () => {
    const { a, commit } = actions(
      null,
      null,
      new Map([['D-p01-03', { seen: true, everWrong: false, lastWrong: false }]]),
    );
    a.start({ ...all, count: 10, only: 'unseen', seconds: 60 });
    expect(commit.mock.calls[0]![0]).toMatchObject({
      queue: ['D-p02-04', 'A-p04-36'],
      seconds: 60,
    });
    const sample = actions(null);
    sample.a.start({ ...all, count: 10 });
    expect(sample.commit.mock.calls[0]![0]?.queue).toHaveLength(3);
  });

  it('when the time runs out, the question is answered as wrong without a choice, and saved', () => {
    const round = started();
    const { a, commit } = actions(round);
    a.timeOut();
    const [r, extra] = commit.mock.calls[0]!;
    expect(r?.answers[0]).toMatchObject({ chosen: null, correct: false, timedOut: true });
    expect(extra?.answer).toMatchObject({ questionId: 'D-p01-03', chosen: null, correct: false });
    const again = actions(r);
    again.a.timeOut();
    expect(again.commit).not.toHaveBeenCalled();
  });

  it('a round of just some questions starts from the cover, in their order, and skips those not in the section', () => {
    const { a, commit } = actions(null);
    a.practice(['A-p04-36', 'gone', 'D-p01-03'], { ...all, seconds: 90 });
    const [round, extra] = commit.mock.calls[0]!;
    expect(round).toMatchObject({ queue: ['A-p04-36', 'D-p01-03'], origin: 'cover', seconds: 90 });
    expect(extra).toBeUndefined();
    const none = actions(null);
    none.a.practice(['gone'], all);
    expect(none.commit).not.toHaveBeenCalled();
  });

  it('starting with no group chosen does nothing', () => {
    const { a, commit } = actions(null);
    a.start({ ...all, groups: [] });
    expect(commit).not.toHaveBeenCalled();
  });

  it('without a round, nothing but «Descartar» and «Reintentar» does anything', () => {
    const { a, commit, retry } = actions(null, index.get('D-p01-03'));
    a.resume();
    a.answer(0);
    a.selfAssess(true);
    a.next();
    a.skip();
    a.finishNow();
    a.home();
    a.restart();
    a.repeatAll();
    a.repeatWrong();
    expect(commit).not.toHaveBeenCalled();
    a.discard();
    expect(commit).toHaveBeenCalledExactlyOnceWith(null);
    a.retrySaving();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('an answer saves the round with it; a second answer to the same question, or none shown, does nothing', () => {
    const round = started();
    const { a, commit } = actions(round);
    a.answer(1);
    const [answered, extra] = commit.mock.calls[0]!;
    expect(extra?.answer).toMatchObject({
      roundId: round.id,
      questionId: 'D-p01-03',
      position: 0,
      chosen: 1,
      correct: false,
    });
    const again = actions(answered);
    again.a.answer(0);
    again.a.selfAssess(true);
    expect(again.commit).not.toHaveBeenCalled();
    const none = actions(round, null);
    none.a.answer(0);
    none.a.selfAssess(false);
    expect(none.commit).not.toHaveBeenCalled();
  });

  it('an answer carries the version of its question when the section gave one, and none otherwise', () => {
    const round = started();
    const entry = index.get('D-p01-03')!;
    const versioned = { ...entry, question: { ...entry.question, version: 4, answerVersion: 2 } };
    const { a, commit } = actions(round, versioned);
    a.answer(0);
    expect(commit.mock.calls[0]![1]?.answer).toMatchObject({ questionVersion: 4 });
    const plain = actions(round);
    plain.a.answer(0);
    expect(plain.commit.mock.calls[0]![1]?.answer).not.toHaveProperty('questionVersion');
  });

  it('a short answer is judged by the student, and saved', () => {
    const nuevas = QUIZ_SECTIONS.nuevas!;
    const shortIndex = questionIndex(nuevas);
    const commit = vi.fn<Commit>();
    const base = {
      commit,
      choose: () => undefined,
      infos: new Map([...shortIndex].map(([id, e]) => [id, e.info])),
      shuffle: false,
      saver: { retry: () => undefined },
      section: nuevas,
      records: null,
    };
    roundActions({ ...base, current: null, round: null }).start({ ...all, groups: ['01'] });
    const round = commit.mock.calls[0]![0]!;
    roundActions({ ...base, current: shortIndex.get('N01-01'), round }).selfAssess(true);
    expect(commit.mock.calls[1]![1]?.answer).toMatchObject({ questionId: 'N01-01', correct: true });
  });

  it('«Repetir las malas» with none wrong does nothing; with one, a round of it', () => {
    const round = started();
    const right = actions(round);
    right.a.answer(0);
    const finished = {
      ...right.commit.mock.calls[0]![0]!,
      screen: 'results' as const,
      finished: true,
    };
    const none = actions(finished);
    none.a.repeatWrong();
    expect(none.commit).not.toHaveBeenCalled();
    const wrong = actions(round);
    wrong.a.answer(2);
    const after = actions({ ...wrong.commit.mock.calls[0]![0]!, finished: true });
    after.a.repeatWrong();
    expect(after.commit.mock.calls[0]![0]).toMatchObject({
      queue: ['D-p01-03'],
      origin: 'repeat_wrong',
    });
  });

  it('the moves of a round commit the round each one gives', () => {
    const round = started();
    const { a, commit } = actions(round);
    a.skip();
    a.finishNow();
    a.home();
    a.resume();
    a.restart();
    a.repeatAll();
    a.next();
    expect(commit.mock.calls.map(([r]) => [r?.screen, r?.origin, r?.queue[0]])).toEqual([
      ['question', 'cover', 'D-p02-04'],
      ['results', 'cover', 'D-p01-03'],
      ['cover', 'cover', 'D-p01-03'],
      ['question', 'cover', 'D-p01-03'],
      ['question', 'restart', 'D-p01-03'],
      ['question', 'repeat_all', 'D-p01-03'],
      ['question', 'cover', 'D-p01-03'],
    ]);
  });
});

/** A repeatable random for the samples: each seed a different one. */
function seededRandom(seed: number) {
  let x = seed + 1;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

describe('roundActions with questions in a set', () => {
  const setIndex = questionIndex(SETS_DETAIL);
  const setInfos = new Map([...setIndex].map(([id, e]) => [id, e.info]));
  const p: Preferences = { ...all, groups: ['g1', 'g2'], units: ['s01', 's02'] };

  function setActions(round: Round | null, random = seededRandom(1)) {
    const commit = vi.fn<Commit>();
    const a = roundActions({
      commit,
      choose: () => undefined,
      current: round ? setIndex.get(round.queue[round.index]!) : null,
      infos: setInfos,
      shuffle: false,
      round,
      saver: { retry: vi.fn() },
      section: SETS_DETAIL,
      records: null,
      random,
    });
    return { a, commit };
  }
  const firstOf = (commit: ReturnType<typeof setActions>['commit']) => commit.mock.calls[0]![0]!;

  it('a sample takes each set whole', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { a, commit } = setActions(null, seededRandom(seed));
      a.start({ ...p, count: 4 });
      const queue = firstOf(commit).queue.join();
      expect(queue.includes('p') ? queue.includes('p1,p2') : true).toBe(true);
      expect(queue.includes('t') ? queue.includes('t1,t2,t3') : true).toBe(true);
    }
  });

  it('a round of some questions brings the rest of their sets', () => {
    const { a, commit } = setActions(null);
    a.practice(['y1', 't2'], p);
    expect(firstOf(commit).queue).toEqual(['y1', 't1', 't2', 't3']);
  });

  it('«Saltar» is offered at a set’s start and moves the whole set; not halfway through it', () => {
    const start = setActions(null);
    start.a.start(p);
    const round = next(answerChoice(firstOf(start.commit), setInfos.get('x1')!, 0));
    const atPair = setActions(round);
    expect(atPair.a.skippable).toBe(true);
    atPair.a.skip();
    expect(firstOf(atPair.commit).queue).toEqual(['x1', 'x2', 't1', 't2', 't3', 'y1', 'p1', 'p2']);
    const atP2 = next(answerChoice(round, setInfos.get('p1')!, 0));
    const halfway = setActions(atP2);
    expect(halfway.a.skippable).toBe(false);
    halfway.a.skip();
    expect(firstOf(halfway.commit)).toBe(atP2);
    expect(setActions(null).a.skippable).toBe(false);
  });
});
