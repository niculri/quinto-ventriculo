// Tests the study adapter's counts: what each read says when refused, what a missing part of an answer reads as, the
// decks and tests the days of study are asked for, and the split by priority and by region and source.
import { describe, expect, it } from 'vitest';
import { remoteStudyRepository } from '../';
import type { StudyRepository } from '../';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer } from '../../../../../test/studentData';

function repo(answer: DataAnswer = {}) {
  const { client, requests } = answeredClient(() => answer);
  return { study: remoteStudyRepository(client), requests };
}

const UNTIL = new Date('2026-11-10T07:00:00Z');

const REFUSED: [string, (s: StudyRepository) => Promise<unknown>][] = [
  ['leer tu avance', (s) => s.deckProgress(UNTIL)],
  ['leer tus mazos estudiados', (s) => s.answeredDecks()],
  ['leer tu tiempo por tarjeta', (s) => s.medianAnswerMs()],
  ['leer tus días de estudio', (s) => s.heatmap(['d1'], ['q1'])],
  ['leer tus estadísticas', (s) => s.cardStats(['d1'])],
  ['leer tu avance', (s) => s.homeCounts(['d1'], UNTIL, {})],
];

describe('a refused count', () => {
  it.each(REFUSED)('«No se pudo %s»', async (what, call) => {
    const { study } = repo(refusal('42501', 'not_allowed'));
    await expect(call(study)).rejects.toThrow(`No se pudo ${what}: not_allowed`);
  });
});

describe('the counts', () => {
  it('no answers yet: no median time', async () => {
    expect(await repo().study.medianAnswerMs()).toBeNull();
  });

  it('the days of all decks ask for none; of some, or of some tests, for those', async () => {
    const { study, requests } = repo({ body: {} });
    expect(await study.heatmap(null)).toEqual({ days: [], due: [], tests: [] });
    await study.heatmap(['d1', 'd2']);
    await study.heatmap(null, ['q1']);
    expect(requests.map((r) => r.args)).toEqual([
      {},
      { p_deck_ids: ['d1', 'd2'] },
      { p_quiz_ids: ['q1'] },
    ]);
  });

  it('the home page’s counts: nothing to ask for no decks; a missing list reads as empty', async () => {
    const empty = repo();
    expect(await empty.study.homeCounts([], UNTIL, {})).toEqual({ decks: [], truncated: false });
    expect(empty.requests).toEqual([]);
    const { study } = repo({ body: { truncated: true, decks: [['d1', 4, 1, 2, 0, 0.8, null]] } });
    expect(await study.homeCounts(['d1'], UNTIL, {})).toEqual({
      truncated: true,
      decks: [
        { deckId: 'd1', seen: 4, hiddenNew: 1, touched: 2, suspended: 0, recall: 0.8, due: [] },
      ],
    });
    expect(await repo().study.homeCounts(['d1'], UNTIL, {})).toEqual({
      decks: [],
      truncated: false,
    });
  });
});

describe('the counts by priority, region and source', () => {
  it('the home page’s: 2 and 3 as the database splits them, 1 the rest; a deck without them, all of 1', async () => {
    const { study } = repo({
      body: {
        decks: [
          ['d1', 10, 4, 2, 3, 6, null],
          ['d2', 1, 0, 0, 0, 1, null],
        ],
        priorities: [
          ['d1', 2, 3, 1, 1, 2],
          ['d1', 3, 2, 2, 0, 1],
        ],
      },
    });
    const [d1, d2] = (await study.homeCounts(['d1', 'd2'], UNTIL, {})).decks;
    expect(d1!.byPriority).toEqual({
      seen: [5, 3, 2],
      hiddenNew: [1, 1, 2],
      suspended: [2, 1, 0],
      recall: [3, 2, 1],
    });
    expect(d2!.byPriority).toEqual({
      seen: [1, 0, 0],
      hiddenNew: [0, 0, 0],
      suspended: [0, 0, 0],
      recall: [1, 0, 0],
    });
  });

  it('a deck’s progress, with its regions and sources only when it has them', async () => {
    const row = {
      deck_id: 'd1',
      seen: 3,
      new_suspended: 1,
      overdue: 0,
      new_today: 0,
      new_yesterday: 0,
      seen_by_priority: [1, 2, 0],
      new_suspended_by_priority: [0, 0, 1],
    };
    const { study } = repo({
      body: [
        { ...row, by_facet: [['mano', 'Atlas', 2, 2, 1]] },
        { ...row, deck_id: 'd2', by_facet: null },
        { ...row, deck_id: 'd3' },
      ],
    });
    const [placed, plain, without] = await study.deckProgress(UNTIL);
    expect(placed).toMatchObject({
      seenByPriority: [1, 2, 0],
      newSuspendedByPriority: [0, 0, 1],
      byFacet: [{ region: 'mano', source: 'Atlas', seen: [0, 2, 0], newSuspended: [0, 1, 0] }],
    });
    expect(plain).not.toHaveProperty('byFacet');
    expect(without).not.toHaveProperty('byFacet');
  });
});
