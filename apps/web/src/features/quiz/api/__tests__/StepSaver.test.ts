// Tests of saving a test's steps in batches and in the background: when a batch leaves, its retries, what the database
// refuses, and the copy kept in this browser that is sent when the test is read again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StepRefusedError } from '../repository';
import type { AnswerInfo, QuizRepository, QuizStep, RoundInfo, SaveOptions } from '../repository';
import { BATCH_WAIT_MS, StepSaver, leavesAtOnce } from '../StepSaver';
import { readWaiting } from '../waitingSteps';

interface Sent {
  step: QuizStep;
  keepalive: boolean;
}

function repository(
  over: Partial<QuizRepository> & { fail?: () => Error | null } = {},
): QuizRepository & { sent: Sent[] } {
  const sent: Sent[] = [];
  return {
    sent,
    load: async () => ({}),
    owner: () => 'u1',
    openRounds: async () => [],
    history: async () => ({ rounds: [], answers: [] }),
    questionStatus: async () => [],
    save: async (step: QuizStep, options: SaveOptions = {}) => {
      const error = over.fail?.();
      if (error) throw error;
      sent.push({ step: structuredClone(step), keepalive: options.keepalive ?? false });
    },
    ...over,
  };
}

const info = (id: string, over: Partial<RoundInfo> = {}): RoundInfo => ({
  id,
  origin: 'cover',
  questionCount: 10,
  shuffled: false,
  shuffleOptions: false,
  startedAt: '2026-12-18T10:00:00.000Z',
  finished: false,
  ...over,
});
const answer = (position: number, roundId = 'r1'): AnswerInfo => ({
  roundId,
  questionId: `p${position}`,
  position,
  chosen: 0,
  correct: true,
  answeredAt: '2026-12-18T10:01:00.000Z',
});
const step = (round: unknown, extra: Partial<QuizStep> = {}): QuizStep => ({
  quizId: 'q',
  sectionId: 's',
  round,
  roundInfo: info('r1'),
  ...extra,
});
/** What the page does with a question: answers it, then «Siguiente». */
const answerAndNext = (saver: StepSaver, position: number) => {
  saver.push(step(`a${position}`, { answer: answer(position) }));
  saver.push(step(`n${position}`));
};
const tick = () => vi.advanceTimersByTimeAsync(0);
/** Sends what waits and waits for it, with the retries' delays gone by. */
const flushed = async (saver: StepSaver) => {
  const done = saver.flush();
  await vi.advanceTimersByTimeAsync(5000);
  await done;
};
const positions = (s: Sent) => s.step.answers?.map((a) => a.position) ?? [];

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('when a batch leaves', () => {
  it('five answers and their «Siguiente» go in one call, with the last round', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    for (const p of [0, 1, 2, 3]) answerAndNext(saver, p);
    await tick();
    expect(repo.sent).toEqual([]);
    saver.push(step('a4', { answer: answer(4) }));
    await tick();
    expect(repo.sent).toHaveLength(1);
    expect(positions(repo.sent[0]!)).toEqual([0, 1, 2, 3, 4]);
    expect(repo.sent[0]!.step).not.toHaveProperty('answer');
    expect(repo.sent[0]!.step.round).toBe('a4');
    expect(saver.pending).toBe(0);
  });

  it('a minute after the first step that waits, not after the last', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    answerAndNext(saver, 0);
    await vi.advanceTimersByTimeAsync(BATCH_WAIT_MS / 2);
    answerAndNext(saver, 1);
    await vi.advanceTimersByTimeAsync(BATCH_WAIT_MS / 2 - 1);
    expect(repo.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(repo.sent.map(positions)).toEqual([[0, 1]]);
    expect(repo.sent[0]!.step.round).toBe('n1');
  });

  it('as the page hides, with `keepalive`; once it shows again, as any other', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    answerAndNext(saver, 0);
    saver.hide();
    await tick();
    expect(repo.sent.map((s) => [positions(s), s.keepalive])).toEqual([[[0], true]]);
    saver.shown();
    answerAndNext(saver, 1);
    await flushed(saver);
    expect(repo.sent.map((s) => s.keepalive)).toEqual([true, false]);
  });

  it('when the page asks (a choice, a new round, its end), with what waited before it, in order', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    answerAndNext(saver, 0);
    saver.push(step('r2', { roundInfo: info('r2') }), { now: true });
    await tick();
    expect(repo.sent.map((s) => [s.step.round, positions(s)])).toEqual([
      ['n0', [0]],
      ['r2', []],
    ]);
    saver.push(
      step('end', { roundInfo: info('r2', { finished: true }), answer: answer(0, 'r2') }),
      { now: true },
    );
    await tick();
    expect(repo.sent.at(-1)?.step.roundInfo?.finished).toBe(true);
  });

  it('a step of another round, section or test closes the batch waiting, which leaves', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    answerAndNext(saver, 0);
    saver.push(step(null, { roundInfo: undefined }));
    await tick();
    expect(repo.sent.map((s) => s.step.round)).toEqual(['n0']);
    saver.push({ quizId: 'q', sectionId: 'otra', round: 'x' });
    saver.push({ quizId: 'otro', sectionId: 'otra', round: 'y' });
    await tick();
    expect(repo.sent.map((s) => s.step.round)).toEqual(['n0', null, 'x']);
    await flushed(saver);
    expect(repo.sent.map((s) => s.step.round)).toEqual(['n0', null, 'x', 'y']);
  });

  it('a step joined keeps what it does not say: the choices, the round info and the move', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    const preferences = { groups: ['01'] };
    const moved = { fromRound: 'r0', positions: [[0, 0] as [number, number]] };
    saver.push(step('a', { preferences, moved }));
    saver.push({ quizId: 'q', sectionId: 's', round: 'b', roundInfo: info('r1') });
    saver.push(step('c', { answer: answer(1) }));
    await flushed(saver);
    expect(repo.sent.map((s) => s.step)).toEqual([
      {
        quizId: 'q',
        sectionId: 's',
        round: 'c',
        preferences,
        roundInfo: info('r1'),
        answers: [answer(1)],
        moved,
      },
    ]);
  });

  it('steps given while a batch is on its way wait for the next one', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const sent: QuizStep[] = [];
    const saver = new StepSaver(
      repository({
        save: async (s) => {
          if (!sent.length) await gate;
          sent.push(s);
        },
      }),
    );
    for (const p of [0, 1, 2, 3, 4]) answerAndNext(saver, p);
    answerAndNext(saver, 5);
    expect(saver.pending).toBe(2);
    release();
    await flushed(saver);
    expect(sent.map((s) => s.answers?.length)).toEqual([5, 1]);
  });

  it('is saved, for what reads it again, once its batch is', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    let saved = false;
    saver.push(step('a', { answer: answer(0) }));
    void saver.whenSaved().then(() => (saved = true));
    await tick();
    expect(saved).toBe(false);
    await vi.advanceTimersByTimeAsync(BATCH_WAIT_MS);
    expect(saved).toBe(true);
    await expect(saver.whenSaved()).resolves.toBeUndefined();
  });
});

describe('failures', () => {
  it('retries, then stops and keeps every answer for «Reintentar»', async () => {
    let fail = 3;
    const repo = repository({ fail: () => (fail-- > 0 ? new Error('sin conexión') : null) });
    const saver = new StepSaver(repo, [1, 1]);
    answerAndNext(saver, 0);
    await flushed(saver);
    expect(saver.failed?.message).toBe('sin conexión');
    answerAndNext(saver, 1);
    await tick();
    expect(saver.pending).toBe(2);
    expect(repo.sent).toEqual([]);
    saver.retry();
    await flushed(saver);
    expect(saver.failed).toBeNull();
    expect(repo.sent.map(positions)).toEqual([[0], [1]]);
  });

  it('after a failure the next batch leaves on its own and takes the failed one first', async () => {
    let down = true;
    const repo = repository({ fail: () => (down ? new Error('sin conexión') : null) });
    const saver = new StepSaver(repo, []);
    saver.push(step('a', { answer: answer(0) }), { now: true });
    await tick();
    expect(saver.failed).not.toBeNull();
    down = false;
    for (const p of [1, 2, 3, 4, 5]) answerAndNext(saver, p);
    await tick();
    expect(saver.failed).toBeNull();
    expect(repo.sent.map(positions)).toEqual([[0], [1, 2, 3, 4, 5]]);
  });

  it('a batch the database refuses is dropped at once, said, and the batches after it are saved', async () => {
    const repo = repository({
      save: async (s) => {
        if (s.round === 'x') throw new StepRefusedError('demasiado grande');
        repo.sent.push({ step: s, keepalive: false });
      },
    });
    const saver = new StepSaver(repo, [1, 1]);
    let saved = false;
    saver.push({ quizId: 'q', sectionId: 's', round: 'x' });
    void saver.whenSaved().then(() => (saved = true));
    saver.push({ quizId: 'q', sectionId: 't', round: 'y' });
    await flushed(saver);
    expect(repo.sent.map((s) => s.step.round)).toEqual(['y']);
    expect(saver.refused?.message).toBe('demasiado grande');
    expect(saver.failed).toBeNull();
    expect(saver.pending).toBe(0);
    expect(saved).toBe(true);
  });

  it('what is thrown that is not an error is kept as one, with its text', async () => {
    const saver = new StepSaver(
      repository({
        save: async () => {
          const thrown: unknown = 'sin red';
          throw thrown;
        },
      }),
      [],
    );
    saver.push({ quizId: 'q', sectionId: 's', round: 'x' });
    await flushed(saver);
    expect(saver.failed).toBeInstanceOf(Error);
    expect(saver.failed?.message).toBe('sin red');
  });

  it('leaving is at risk only after a failure, while a batch goes without `keepalive`, or if it is too large', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const saver = new StepSaver(repository({ save: () => gate }), []);
    answerAndNext(saver, 0);
    expect(saver.atRisk).toBe(false);
    saver.push(step('r2', { roundInfo: info('r2') }), { now: true });
    await tick();
    expect(saver.atRisk).toBe(true);
    release();
    await flushed(saver);
    expect(saver.atRisk).toBe(false);
    saver.push(step({ text: 'x'.repeat(70_000) }));
    expect(saver.atRisk).toBe(true);
  });
});

describe('settling a test', () => {
  it('sends what waits and tries again the failed batches, only those saved to the same repository', async () => {
    let down = true;
    let tries = 0;
    const make = () =>
      repository({
        fail: () => {
          tries++;
          return down ? new Error('sin conexión') : null;
        },
      });
    const here = make();
    const elsewhere = new StepSaver(make(), []);
    const saver = new StepSaver(here, []);
    for (const s of [elsewhere, saver]) {
      s.push({ quizId: 'q', sectionId: 's', round: 'x' });
      await flushed(s);
    }
    expect(await StepSaver.settle(here, 'q')).toBe(true);
    expect(tries).toBe(3);
    down = false;
    expect(await StepSaver.settle(here, 'q')).toBe(false);
    expect(tries).toBe(4);
    expect([saver.pending, elsewhere.pending]).toEqual([0, 1]);
  });

  it('a batch waiting on a page is sent before the test is read', async () => {
    const repo = repository();
    const saver = new StepSaver(repo);
    answerAndNext(saver, 0);
    expect(await StepSaver.settle(repo, 'q')).toBe(false);
    expect(repo.sent.map(positions)).toEqual([[0]]);
  });
});

describe('the copy kept in this browser', () => {
  it('follows what waits, by student, test and section, and is gone once saved', async () => {
    const saver = new StepSaver(repository());
    answerAndNext(saver, 0);
    saver.push({ quizId: 'q', sectionId: 't', round: 'x' });
    expect(readWaiting('u1', 'q').map((k) => [k.sectionId, k.steps.map((s) => s.round)])).toEqual([
      ['s', ['n0']],
      ['t', ['x']],
    ]);
    expect(readWaiting('u2', 'q')).toEqual([]);
    await flushed(saver);
    expect(readWaiting('u1', 'q')).toEqual([]);
  });

  it('without a student, none is kept', () => {
    const saver = new StepSaver(repository({ owner: () => null }));
    answerAndNext(saver, 0);
    expect(localStorage.length).toBe(0);
  });

  it('what a page left is sent as it was when the test is read again, and only the student’s', async () => {
    const left = new StepSaver(repository({ fail: () => new Error('cerrada') }), []);
    answerAndNext(left, 0);
    answerAndNext(left, 1);
    const other = new StepSaver(repository({ owner: () => 'u2' }));
    other.push(step('ajeno', { answer: answer(7) }));
    const next = repository();
    expect(await StepSaver.settle(next, 'q')).toBe(false);
    expect(next.sent.map((s) => [s.step.round, positions(s)])).toEqual([['n1', [0, 1]]]);
    expect(readWaiting('u1', 'q')).toEqual([]);
    expect(readWaiting('u2', 'q')).toHaveLength(1);
  });

  it('if the section was saved after it, its answers go on the round saved there, without its choices', async () => {
    const left = new StepSaver(repository({ fail: () => new Error('cerrada') }), []);
    left.push(step('vieja', { answer: answer(0), preferences: { groups: ['01'] } }));
    const later = new Date(Date.now() + 1000).toISOString();
    const next = repository({
      load: async () => ({ s: { preferences: {}, round: { id: 'r9' }, updatedAt: later } }),
    });
    expect(await StepSaver.settle(next, 'q')).toBe(false);
    expect(next.sent.map((s) => s.step)).toEqual([
      {
        quizId: 'q',
        sectionId: 's',
        round: { id: 'r9' },
        roundInfo: info('r1'),
        answers: [answer(0)],
      },
    ]);
  });

  it('what cannot be sent stays for the next time; a step refused is dropped', async () => {
    const left = new StepSaver(repository({ fail: () => new Error('cerrada') }), []);
    left.push(step('a', { answer: answer(0) }));
    left.push(step('b', { roundInfo: info('r2') }));
    const down = repository({ fail: () => new Error('caída') });
    expect(await StepSaver.settle(down, 'q')).toBe(true);
    expect(readWaiting('u1', 'q')[0]?.steps).toHaveLength(2);
    const unreadable = repository({
      load: async () => {
        throw new Error('caída');
      },
    });
    expect(await StepSaver.settle(unreadable, 'q')).toBe(true);
    const refusing = repository({
      save: async (s) => {
        if (s.round === 'a') throw new StepRefusedError('no');
        refusing.sent.push({ step: s, keepalive: false });
      },
    });
    expect(await StepSaver.settle(refusing, 'q')).toBe(false);
    expect(refusing.sent.map((s) => s.step.round)).toEqual(['b']);
    expect(readWaiting('u1', 'q')).toEqual([]);
  });

  it('a section a page still holds is left to it', async () => {
    const holding = repository({ fail: () => new Error('caída') });
    const saver = new StepSaver(holding, []);
    answerAndNext(saver, 0);
    await flushed(saver);
    let loads = 0;
    const sameRepo = holding as QuizRepository;
    const original = sameRepo.load;
    sameRepo.load = async (q) => {
      loads++;
      return original(q);
    };
    expect(await StepSaver.settle(holding, 'q')).toBe(true);
    expect(loads).toBe(0);
  });
});

describe('leavesAtOnce', () => {
  it('a choice, another round or none, and the end of one leave at once; the rest waits', () => {
    const open = { id: 'r1', finished: false };
    expect(leavesAtOnce(open, open, false)).toBe(false);
    expect(leavesAtOnce(open, open, true)).toBe(true);
    expect(leavesAtOnce(null, open, false)).toBe(true);
    expect(leavesAtOnce(open, null, false)).toBe(true);
    expect(leavesAtOnce(open, { id: 'r2' }, false)).toBe(true);
    expect(leavesAtOnce(open, { id: 'r1', finished: true }, false)).toBe(true);
    expect(leavesAtOnce({ id: 'r1', finished: true }, { id: 'r1', finished: true }, false)).toBe(
      false,
    );
    expect(leavesAtOnce(undefined, undefined, false)).toBe(false);
  });
});
