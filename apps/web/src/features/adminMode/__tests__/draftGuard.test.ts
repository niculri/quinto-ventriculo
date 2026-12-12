// Tests the guards of the admin mode: what only the draft has reaches no repository; what the students have, always does.
import { describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../../test/fixtures/catalog';
import { fakeApi } from '../../../test/fakes/api';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { localQuizRepository } from '../../quiz/api/repository';
import { localReportsRepository, REPORT_MESSAGES } from '../../reports/api/repository';
import type { NewReport } from '../../reports/api/repository';
import { draftOnly } from '../draftOnly';
import type { DraftOnly } from '../draftOnly';
import { guardQuiz, guardReports, guardStudy } from '../draftGuard';

const DRAFT = { deck: '30', quiz: 'qd', note: 'nd', cardGuid: 'draft-guid' };

const lookup: DraftOnly = {
  is: async (kind, id) =>
    (kind === 'deck' && id === DRAFT.deck) ||
    (kind === 'quiz' && id === DRAFT.quiz) ||
    (kind === 'note' && id === DRAFT.note),
  card: async (ref) => ref.noteGuid === DRAFT.cardGuid,
};

/** Every call that reaches the repository, by name. */
function spied<T extends object>(real: T) {
  const calls: string[] = [];
  const proxy = new Proxy(real, {
    get(target, key, receiver) {
      const v: unknown = Reflect.get(target, key, receiver);
      if (typeof v !== 'function') return v;
      return (...args: unknown[]) => {
        calls.push(String(key));
        return (v as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { proxy, calls };
}

const real = { noteGuid: 'real-guid', ord: 0, deckId: '20' };
const draft = { noteGuid: DRAFT.cardGuid, ord: 0, deckId: DRAFT.deck };
const review = (card: typeof real) =>
  ({ card, expectedUpdatedAt: null, rating: 3 }) as unknown as Parameters<
    ReturnType<typeof fullAnkiStudy>['recordReview']
  >[0];

describe('the guard of the study repository', () => {
  it('lets through what the students have', async () => {
    const { proxy, calls } = spied(fullAnkiStudy());
    const study = guardStudy(proxy, lookup);
    await study.recordReview(review(real)).catch(() => undefined);
    await study.setDeckActivations([{ deckId: '20', active: true }]);
    await study.bury([real], new Date(), false);
    await study.suspend([real], false);
    await study.setFlag(real, 1);
    await study.setFlags([real], 1);
    await study.forget([real], false);
    await study.recordPractice([{ deckId: '20', n: 3 }]);
    await study.unsuspend([real]);
    await study.unbury([real]);
    await study.setDeckPreset('20', null);
    await study.saveAssessmentSetting({ deckId: '20', newPerDay: 5 });
    expect(calls).toEqual([
      'recordReview',
      'setDeckActivations',
      'bury',
      'suspend',
      'setFlag',
      'setFlags',
      'forget',
      'recordPractice',
      'unsuspend',
      'unbury',
      'setDeckPreset',
      'saveAssessmentSetting',
    ]);
  });

  it('answers as done, and writes nothing, what only the draft has', async () => {
    const { proxy, calls } = spied(fullAnkiStudy());
    const study = guardStudy(proxy, lookup);
    expect(await study.recordReview(review(draft))).toHaveProperty('updatedAt');
    await study.setDeckActivations([{ deckId: DRAFT.deck, active: true }]);
    await study.setDeckPreset(DRAFT.deck, null);
    await study.saveAssessmentSetting({ deckId: DRAFT.deck, newPerDay: 5 });
    await study.bury([draft], new Date(), false);
    await study.suspend([draft], true);
    await study.unsuspend([draft]);
    await study.unbury([draft]);
    await study.setFlag(draft, 2);
    await study.setFlags([draft], 2);
    await study.forget([draft], true);
    await study.recordPractice([{ deckId: DRAFT.deck, n: 4 }]);
    // Neither the priorities: a draft's may not be the students' ones.
    await study.setCardPriorities([{ noteGuid: real.noteGuid, ord: 0, priority: 3 }]);
    expect(calls).toEqual([]);
  });

  it('of several switches saved together, only the ones of the students’ decks go through', async () => {
    const base = fullAnkiStudy();
    const study = guardStudy(base, lookup);
    await study.setDeckActivations([
      { deckId: DRAFT.deck, active: true },
      { deckId: '20', active: true },
    ]);
    const saved = await base.deckActivations();
    expect(saved).toContainEqual({ deckId: '20', active: true });
    expect(saved.map((a) => a.deckId)).not.toContain(DRAFT.deck);
  });

  it('undoing an answer of the draft touches nothing; one of the students’ or the last action goes through', async () => {
    const log: unknown[] = [];
    const study = guardStudy(
      {
        ...fullAnkiStudy(),
        undo: async (expected) => {
          log.push(expected);
          return null;
        },
      },
      lookup,
    );
    expect(await study.undo({ ...draft, action: 'answer', actionId: 'x' })).toEqual({
      ...draft,
      action: 'answer',
      rating: null,
    });
    await study.undo({ ...real, action: 'answer' });
    await study.undo();
    expect(log).toEqual([{ ...real, action: 'answer' }, undefined]);
  });

  it('passes the students’ cards on with what each write was asked', async () => {
    const log: unknown[][] = [];
    const base = fullAnkiStudy();
    const study = guardStudy(
      {
        ...base,
        bury: async (...args) => void log.push(['bury', ...args]),
        suspend: async (...args) => void log.push(['suspend', ...args]),
        forget: async (...args) => void log.push(['forget', ...args]),
        setFlags: async (...args) => void log.push(['setFlags', ...args]),
        setFlag: async (...args) => void log.push(['setFlag', ...args]),
      },
      lookup,
    );
    const until = new Date('2026-11-10T12:00:00Z');
    await study.bury([real], until, true);
    await study.suspend([real], true);
    await study.forget([real], true);
    await study.setFlags([real], 3);
    await study.setFlag(real, 4);
    expect(log).toEqual([
      ['bury', [real], until, true],
      ['suspend', [real], true],
      ['forget', [real], true],
      ['setFlags', [real], 3],
      ['setFlag', real, 4],
    ]);
  });

  it('in a mix, writes only what the students have', async () => {
    const suspended: unknown[] = [];
    const practiced: unknown[] = [];
    const study = guardStudy(
      {
        ...fullAnkiStudy(),
        suspend: async (cards) => void suspended.push(cards),
        recordPractice: async (counts) => void practiced.push(counts),
      },
      lookup,
    );
    await study.suspend([draft, real], false);
    await study.recordPractice([
      { deckId: DRAFT.deck, n: 1 },
      { deckId: '20', n: 2 },
    ]);
    expect(suspended).toEqual([[real]]);
    expect(practiced).toEqual([[{ deckId: '20', n: 2 }]]);
  });

  it('does not touch what is only read or the user’s own', async () => {
    const { proxy, calls } = spied(fullAnkiStudy());
    const study = guardStudy(proxy, lookup);
    await study.preferences();
    await study.deckActivations();
    await study.savePreferences({ fullAnki: false });
    expect(calls).toEqual(['preferences', 'deckActivations', 'savePreferences']);
  });
});

describe('what the guard of the study repository asks of the API', () => {
  it('reads the catalog once, and no card, however many cards are written', async () => {
    const catalog = vi.fn(async () => ({
      ...CATALOG,
      adminOnly: { 'deck:30': ['draft'] } as never,
    }));
    const card = vi.fn();
    const study = guardStudy(fullAnkiStudy(), draftOnly(fakeApi({ catalog, card })));
    for (let i = 0; i < 5; i++) {
      await study.recordReview(review({ ...real, noteGuid: `g${i}` })).catch(() => undefined);
    }
    await study.suspend([real, { ...real, noteGuid: 'other' }], false);
    await study.setFlag(real, 1);
    expect(catalog).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
  });
});

describe('the guard of the test repository', () => {
  it('saves a test of the students and not one of the draft', async () => {
    const { proxy, calls } = spied(localQuizRepository(null));
    const quiz = guardQuiz(proxy, lookup);
    await quiz.save({ quizId: DRAFT.quiz, sectionId: 's', round: {} });
    expect(calls).toEqual([]);
    await quiz.save({ quizId: 'q1', sectionId: 's', round: {} }).catch(() => undefined);
    expect(calls).toEqual(['save']);
    await quiz.load(DRAFT.quiz);
    expect(calls).toEqual(['save', 'load']);
  });
});

describe('the guard of the reports', () => {
  const base = { code: null, version: null, location: {}, category: 'wrong', comment: 'x' };
  const report = (kind: NewReport['kind'], id: string) => ({ ...base, kind, id }) as NewReport;

  it('refuses, saying why, a report of what only the draft has', async () => {
    const { proxy, calls } = spied(localReportsRepository({ admin: true }));
    const reports = guardReports(proxy, lookup);
    for (const r of [
      report('note', DRAFT.note),
      report('quiz_question', `${DRAFT.quiz}/q-3`),
      report('card', `${DRAFT.cardGuid}:1`),
    ]) {
      await expect(reports.send(r)).rejects.toThrow(REPORT_MESSAGES.draftOnly);
    }
    expect(calls).toEqual([]);
  });

  it('sends the one of what the students have', async () => {
    const { proxy, calls } = spied(localReportsRepository({ admin: true }));
    const reports = guardReports(proxy, lookup);
    await reports.send(report('note', 'AP-1')).catch(() => undefined);
    await reports.send(report('card', 'a:b:2')).catch(() => undefined);
    await reports.send(report('quiz_question', 'qr/q-1')).catch(() => undefined);
    await reports.send(report('quiz_question', 'qr')).catch(() => undefined);
    expect(calls).toEqual(['send', 'send', 'send', 'send']);
  });

  it('a card’s guid may hold colons: its template is only what comes after the last one', async () => {
    const asked: { noteGuid: string; ord: number }[] = [];
    const own: DraftOnly = {
      is: async () => false,
      card: async (ref) => {
        asked.push(ref);
        return ref.noteGuid === 'draft:guid';
      },
    };
    const { proxy, calls } = spied(localReportsRepository({ admin: true }));
    await expect(guardReports(proxy, own).send(report('card', 'draft:guid:1'))).rejects.toThrow(
      REPORT_MESSAGES.draftOnly,
    );
    expect(asked).toEqual([{ noteGuid: 'draft:guid', ord: 1 }]);
    expect(calls).toEqual([]);
  });

  it('a question of a draft test is refused also by the test’s id alone', async () => {
    const reports = guardReports(localReportsRepository({ admin: true }), lookup);
    await expect(reports.send(report('quiz_question', DRAFT.quiz))).rejects.toThrow(
      REPORT_MESSAGES.draftOnly,
    );
  });
});
