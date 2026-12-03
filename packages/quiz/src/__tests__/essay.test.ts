// Tests of an essay in a round: its score and the pass mark, the answer, the drafts kept in the browser, the time that
// never runs out, «repetir las malas» and a saved round resumed with criteria marked.
import { describe, expect, it } from 'vitest';
import {
  answerChoice,
  answerEssay,
  draftOf,
  editDraft,
  ESSAY_PASS,
  essayPercent,
  essayScore,
  essayTotals,
  finish,
  next,
  repeatWrong,
  restoreDrafts,
  restorePreferences,
  restoreRound,
  selfAssess,
  skip,
  startRound,
  timeOut,
  withoutDrafts,
} from '..';
import type { QuestionInfo, Round } from '..';

const ESSAY: QuestionInfo = {
  id: 'e1',
  essay: {
    points: 1.5,
    criteria: [
      { id: 'a-tipo', points: 0.1 },
      { id: 'a-fund', points: 0.3 },
      { id: 'b-nivel', points: 0.1 },
      { id: 'b-fund', points: 0.3 },
      { id: 'c-1', points: 0.35 },
      { id: 'c-2', points: 0.35 },
    ],
  },
};
const CHOICE: QuestionInfo = { id: 'c1', options: 3, correct: 2 };
const OTHER: QuestionInfo = { id: 'e2', essay: { points: 1, criteria: [{ id: 'x', points: 1 }] } };
const ALL = new Map([ESSAY, CHOICE, OTHER].map((q) => [q.id, q]));
const T0 = new Date('2026-12-02T12:00:00Z');

const start = (questions = [ESSAY, CHOICE, OTHER], seconds?: number) =>
  startRound(questions, { shuffle: false, shuffleOptions: false, id: 'r1', now: T0, seconds });

describe('the score of an essay', () => {
  it('adds the points of the criteria marked, in the order of the question, ignoring ids it does not have', () => {
    expect(essayScore(ESSAY.essay!, ['c-1', 'a-tipo', 'nope', 'a-tipo'])).toEqual({
      criteria: ['a-tipo', 'c-1'],
      score: 0.45,
      correct: false,
    });
  });

  it('is right from 60 % of its points: 0.9 of 1.5 is exactly that, and 0.8 is not', () => {
    expect(ESSAY_PASS).toBe(0.6);
    // 0.1 + 0.3 + 0.1 + 0.3 + 0.1 does not add up to 0.9 exactly in binary.
    const nine = {
      points: 1.5,
      criteria: [0.1, 0.3, 0.1, 0.3, 0.1].map((p, i) => ({ id: `${i}`, points: p })),
    };
    expect(essayScore(nine, ['0', '1', '2', '3', '4'])).toMatchObject({
      score: 0.9,
      correct: true,
    });
    // A hundredth under the pass mark is under it, though the slack is a thousandth.
    const under = {
      points: 1.5,
      criteria: [0.29, 0.6].map((p, i) => ({ id: `${i}`, points: p })),
    };
    expect(essayScore(under, ['0', '1'])).toMatchObject({ score: 0.89, correct: false });
    expect(essayScore(ESSAY.essay!, ['a-tipo', 'a-fund', 'b-fund'])).toMatchObject({
      score: 0.7,
      correct: false,
    });
    expect(essayScore(ESSAY.essay!, [])).toEqual({ criteria: [], score: 0, correct: false });
    expect(essayPercent(1.1, 1.5)).toBe(73);
  });
});

describe('answering an essay', () => {
  it('keeps the criteria and the score, nothing chosen, and answers once', () => {
    const r = answerEssay(start(), ESSAY, ['a-tipo', 'a-fund', 'b-fund', 'c-1'], T0);
    expect(r.answers).toEqual([
      {
        position: 0,
        questionId: 'e1',
        chosen: null,
        correct: true,
        criteria: ['a-tipo', 'a-fund', 'b-fund', 'c-1'],
        score: 1.05,
        at: T0.toISOString(),
      },
    ]);
    expect(answerEssay(r, ESSAY, [])).toBe(r);
  });

  it('only the essay on screen, and an essay is not «la sabía»', () => {
    expect(() => answerEssay(start(), OTHER, [])).toThrow(/La pregunta en pantalla es e1/);
    expect(() => answerEssay({ ...start(), screen: 'cover' }, ESSAY, [])).toThrow();
    expect(() => answerEssay(start([CHOICE]), CHOICE, [])).toThrow(/no es de desarrollo/);
    expect(() => selfAssess(start(), ESSAY, true)).toThrow(/de desarrollo/);
  });

  it('a round of essays alone has no time, also when it repeats one with time', () => {
    expect(start([ESSAY, OTHER], 60).seconds).toBeUndefined();
    const essayWrong = next(answerEssay(start([ESSAY, CHOICE], 60), ESSAY, [], T0));
    const bothWrong = finish(timeOut(essayWrong, CHOICE, T0));
    expect(repeatWrong(bothWrong, ALL, { id: 'r2' })!.seconds).toBe(60);
    const onlyEssayWrong = finish(answerChoice(essayWrong, CHOICE, 2, T0));
    expect(repeatWrong(onlyEssayWrong, ALL, { id: 'r3' })!.seconds).toBeUndefined();
  });

  it('has no time: it never runs out, also in a round with time', () => {
    const r = start([ESSAY, CHOICE], 60);
    expect(timeOut(r, ESSAY, T0)).toBe(r);
    expect(timeOut(next(answerEssay(r, ESSAY, [])), CHOICE, T0).answers[1]).toMatchObject({
      timedOut: true,
    });
  });

  it('«repetir las malas» takes the essays under the pass mark', () => {
    let r = next(answerEssay(start(), ESSAY, ['c-1'], T0));
    r = next({
      ...r,
      answers: [...r.answers, { position: 1, questionId: 'c1', chosen: 2, correct: true, at: '' }],
    });
    r = next(answerEssay(r, OTHER, ['x'], T0));
    expect(r.finished).toBe(true);
    expect(repeatWrong(r, ALL, { id: 'r2' })!.queue).toEqual(['e1']);
  });

  it('the totals of the essays answered in a round', () => {
    let r = next(answerEssay(start(), ESSAY, ['a-fund', 'c-2'], T0));
    r = next({
      ...r,
      answers: [...r.answers, { position: 1, questionId: 'c1', chosen: 2, correct: true, at: '' }],
    });
    r = answerEssay(r, OTHER, ['x'], T0);
    expect(essayTotals(r, ALL)).toEqual({ count: 2, score: 1.65, points: 2.5 });
    expect(essayTotals(start(), ALL)).toEqual({ count: 0, score: 0, points: 0 });
  });
});

describe('the drafts of an essay', () => {
  it('what is written, the rubric shown and the criteria marked, by question; once answered only the text', () => {
    let r = editDraft(start(), ESSAY, { text: 'Es poblacional.' });
    r = editDraft(r, ESSAY, { revealed: true, criteria: ['a-tipo'] });
    expect(draftOf(r)).toEqual({ text: 'Es poblacional.', revealed: true, criteria: ['a-tipo'] });
    r = answerEssay(r, ESSAY, ['a-tipo'], T0);
    r = editDraft(r, ESSAY, { text: 'Otra cosa.', criteria: [] });
    expect(draftOf(r)).toEqual({ text: 'Otra cosa.', revealed: true, criteria: ['a-tipo'] });
    expect(draftOf(editDraft(r, ESSAY, { revealed: false }))).toEqual(draftOf(r));
    expect(draftOf(start())).toEqual({ text: '', revealed: false, criteria: [] });
    expect(editDraft(r, OTHER, { text: 'x' })).toBe(r);
    expect(editDraft(start([CHOICE]), CHOICE, { text: 'x' }).drafts).toBeUndefined();
  });

  it('follow their question when it is skipped, and are cut at 20 000 characters', () => {
    const r = skip(editDraft(start(), ESSAY, { text: 'x'.repeat(20_001) }));
    expect(r.queue).toEqual(['c1', 'e2', 'e1']);
    expect(draftOf(r, 'e1').text).toHaveLength(20_000);
  });

  it('never go to the database, and are dropped when the round ends', () => {
    const r = editDraft(start([ESSAY]), ESSAY, { text: 'Mi respuesta' });
    expect(withoutDrafts(r)).not.toHaveProperty('drafts');
    expect(withoutDrafts(r).answers).toBe(r.answers);
    expect(next(answerEssay(r, ESSAY, [], T0))).not.toHaveProperty('drafts');
  });

  it('come back from the browser only for the same round, its essays and the criteria they still have', () => {
    const r = start();
    const saved = {
      roundId: 'r1',
      drafts: {
        e1: { text: 'Hola', revealed: true, criteria: ['a-tipo', 'gone', 3] },
        e2: { text: 4, revealed: 'yes', criteria: 'x' },
        c1: { text: 'not an essay' },
        gone: { text: 'left the round' },
      },
    };
    expect(restoreDrafts(r, saved, ALL).drafts).toEqual({
      e1: { text: 'Hola', revealed: true, criteria: ['a-tipo'] },
    });
    expect(restoreDrafts(r, { ...saved, roundId: 'r0' }, ALL)).toBe(r);
    expect(restoreDrafts(r, null, ALL)).toBe(r);
    expect(restoreDrafts(r, { roundId: 'r1', drafts: null }, ALL)).toBe(r);
    expect(restoreDrafts(r, { roundId: 'r1', drafts: { e1: [] } }, ALL)).toBe(r);
    expect(restoreDrafts({ ...r, finished: true }, saved, ALL).drafts).toBeUndefined();
  });
});

describe('a saved round with essays', () => {
  const saved = (answer: Record<string, unknown>): Round =>
    restoreRound(
      {
        ...start(),
        index: 1,
        top: 1,
        answers: [{ position: 0, questionId: 'e1', at: 't', ...answer }],
      },
      ALL,
    )!;

  it('resumes with the criteria marked, scored by today’s rubric', () => {
    const today = new Map(ALL).set('e1', {
      id: 'e1',
      essay: { points: 1, criteria: [{ id: 'a-tipo', points: 1 }] },
    });
    const raw = {
      ...start(),
      index: 1,
      top: 1,
      answers: [
        {
          position: 0,
          questionId: 'e1',
          chosen: null,
          correct: false,
          criteria: ['a-tipo', 'c-1'],
          score: 0.45,
          at: 't',
        },
      ],
    };
    expect(restoreRound(raw, today)!.answers[0]).toEqual({
      position: 0,
      questionId: 'e1',
      chosen: null,
      correct: true,
      criteria: ['a-tipo'],
      score: 1,
      at: 't',
    });
  });

  it('drops an essay answer without criteria, with something chosen, or timed out', () => {
    expect(saved({ chosen: null, correct: true }).answers).toEqual([]);
    expect(saved({ chosen: 1, criteria: [] }).answers).toEqual([]);
    expect(saved({ chosen: null, timedOut: true, criteria: 'x' }).answers).toEqual([]);
    expect(saved({ chosen: null, criteria: [7, 'c-1'] }).answers[0]).toMatchObject({
      criteria: ['c-1'],
      score: 0.35,
    });
  });
});

describe('the kind of question on the cover', () => {
  it('all, the ones with alternatives or the essays; anything else, all', () => {
    expect(restorePreferences({ kind: 'essay' }, ['g']).kind).toBe('essay');
    expect(restorePreferences({ kind: 'choice' }, ['g']).kind).toBe('choice');
    expect(restorePreferences({ kind: 'short' }, ['g']).kind).toBe('all');
    expect(restorePreferences(null, ['g']).kind).toBe('all');
  });
});
