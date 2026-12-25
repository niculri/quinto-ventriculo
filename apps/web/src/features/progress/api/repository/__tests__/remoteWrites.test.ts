// Tests the study adapter's writes: which refusals are the answer and which the connection, what each one says, and
// how the card sync moves with what the database reconciled.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CardChangedError,
  ConnectionError,
  PracticeRefusedError,
  remoteStudyRepository,
  UndoRefusedError,
} from '../';
import type { StudyRepository } from '../';
import { createStudentData } from '../../../../../shared/lib/studentData';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer, DataRequest } from '../../../../../test/studentData';

function repo(answer: (request: DataRequest) => DataAnswer | undefined = () => undefined) {
  const { client, requests } = answeredClient(answer);
  return { study: remoteStudyRepository(client), requests };
}

const REF = { noteGuid: 'g1', ord: 0, deckId: 'd1' };
const REVIEW = {
  card: REF,
  expectedUpdatedAt: '2026-11-09T12:00:00.123456+00:00',
  rating: 3,
  queueBefore: 'review',
  interval: 4,
  lastInterval: 3,
  durationMs: 5000,
  state: { phase: 'review' },
  bury: [],
  buriedUntil: null,
} as unknown as Parameters<StudyRepository['recordReview']>[0];

const REFUSED: [string, (s: StudyRepository) => Promise<unknown>][] = [
  ['enterrar', (s) => s.bury([REF], new Date('2026-11-10T07:00:00Z'), false)],
  ['suspender', (s) => s.suspend([REF], false)],
  ['marcar la tarjeta', (s) => s.setFlag(REF, 1)],
  ['marcar las tarjetas', (s) => s.setFlags([REF], 1)],
  ['quitar la suspensión', (s) => s.unsuspend([REF])],
  ['desenterrar', (s) => s.unbury([REF])],
  ['olvidar las tarjetas', (s) => s.forget([REF], true)],
  ['deshacer', (s) => s.undo()],
  ['guardar tu respuesta', (s) => s.recordReview(REVIEW)],
  ['leer tu avance', (s) => s.cardsSyncedTo()],
  ['poner al día tus tarjetas', (s) => s.reconcileCards({ since: 0, upTo: 1, changes: [] })],
  [
    'guardar las prioridades de tus tarjetas',
    (s) => s.setCardPriorities([{ noteGuid: 'g1', ord: 0, priority: 2 }]),
  ],
];

describe('a refused write', () => {
  it.each(REFUSED)('«No se pudo %s» with the database’s message', async (what, call) => {
    const { study } = repo(() => refusal('XX000', 'internal error'));
    await expect(call(study)).rejects.toThrow(`No se pudo ${what}: internal error`);
  });

  it('an answer to a card somebody changed is a CardChangedError, to read the card again', async () => {
    const { study } = repo(() => refusal('P0001', 'record_review: card_changed'));
    await expect(study.recordReview(REVIEW)).rejects.toBeInstanceOf(CardChangedError);
  });
});

describe('a request that got no answer', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(REFUSED)('«No se pudo %s: no hay conexión», a ConnectionError', async (what, call) => {
    const { study } = repo(() => {
      throw new TypeError('Failed to fetch');
    });
    const e: unknown = await call(study).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ConnectionError);
    expect((e as Error).message).toBe(`No se pudo ${what}: no hay conexión.`);
  });

  it.each([401, 408, 429, 502, 503, 504, 520, 521, 522, 523, 524])(
    'a reply %i says «later» or comes of a request sent without the session, not «no»: a ConnectionError too',
    async (status) => {
      const { study } = repo(() => ({ status, body: { message: 'later' } }));
      await expect(study.recordReview(REVIEW)).rejects.toBeInstanceOf(ConnectionError);
    },
  );

  it('a 500 is the database saying no: the usual error, which is not asked again', async () => {
    const { study } = repo(() => ({ status: 500, body: { code: 'XX000', message: 'internal' } }));
    const e: unknown = await study.recordReview(REVIEW).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(ConnectionError);
    expect((e as Error).message).toBe('No se pudo guardar tu respuesta: internal');
  });

  it('no write, nor the reading of the cards, waits more than 20 s: out of time is no answer', async () => {
    const late = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(late.signal);
    const signals: unknown[] = [];
    const session = { token: 't', user: { id: 'u' } };
    const client = createStudentData(
      { current: async () => session, subscribe: () => () => undefined },
      async (_input, init) => {
        signals.push(init?.signal);
        throw new DOMException('The operation timed out.', 'TimeoutError');
      },
    );
    const study = remoteStudyRepository(client);
    await expect(study.setFlag(REF, 1)).rejects.toBeInstanceOf(ConnectionError);
    await expect(study.cards(['d1'])).rejects.toBeInstanceOf(ConnectionError);
    expect(timeout).toHaveBeenCalledWith(20_000);
    expect(signals).toEqual([late.signal, late.signal]);
  });
});

describe('the practice', () => {
  it('only the decks with something practised are sent, and nothing when none has', async () => {
    const { study, requests } = repo();
    await study.recordPractice([{ deckId: 'd1', n: 0 }]);
    expect(requests).toEqual([]);
    await study.recordPractice([
      { deckId: 'd1', n: 0 },
      { deckId: 'd2', n: 3 },
    ]);
    expect(requests.map((r) => r.args)).toEqual([{ p: { decks: [{ deckId: 'd2', n: 3 }] } }]);
  });

  it.each(['42501', '22023', 'P0001'])(
    'a refusal %s is the answer, not the network: a PracticeRefusedError',
    async (code) => {
      const { study } = repo(() => refusal(code, 'refused'));
      const e: unknown = await study
        .recordPractice([{ deckId: 'd1', n: 1 }])
        .catch((x: unknown) => x);
      expect(e).toBeInstanceOf(PracticeRefusedError);
      expect((e as Error).message).toBe('No se pudo guardar tu repaso: refused');
    },
  );

  it('another failure is the usual error, that can be retried', async () => {
    const { study } = repo(() => refusal('57014', 'timeout'));
    const e: unknown = await study
      .recordPractice([{ deckId: 'd1', n: 1 }])
      .catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(PracticeRefusedError);
    expect((e as Error).message).toBe('No se pudo guardar tu repaso: timeout');
  });
});

describe('the card sync', () => {
  it('starts from where a page that was behind left rows to repair, else from what was synced, else 0', async () => {
    const read = (row: unknown) =>
      repo(() => ({ body: row === null ? [] : [row] })).study.cardsSyncedTo();
    expect(await read({ synced_to: 9, repair_from: 4 })).toBe(4);
    expect(await read({ synced_to: 9, repair_from: null })).toBe(9);
    expect(await read(null)).toBe(0);
  });

  it('a reconciling that applied moves the header of the writes; one another tab got first does not', async () => {
    let applied = false;
    const { study, requests } = repo((r) => {
      if (r.name === 'read_card_sync') return { body: [{ synced_to: 5, repair_from: null }] };
      if (r.name === 'reconcile_cards') return { body: { applied, syncedTo: 8, changed: 2 } };
      return undefined;
    });
    await study.cardsSyncedTo();
    expect(await study.reconcileCards({ since: 5, upTo: 8, changes: [] })).toEqual({
      applied: false,
      syncedTo: 8,
      changed: 2,
    });
    await study.setFlag(REF, 1);
    expect(requests.at(-1)!.headers.get('x-card-sync')).toBe('5');
    applied = true;
    await study.reconcileCards({ since: 5, upTo: 8, changes: [] });
    await study.setFlag(REF, 1);
    expect(requests.at(-1)!.headers.get('x-card-sync')).toBe('8');
  });
});

describe('an answer', () => {
  it('sends what it does not know as null and gives the id the database named it with', async () => {
    const { study, requests } = repo(() => ({ body: { actionId: 'a1', updatedAt: 't' } }));
    expect(await study.recordReview(REVIEW)).toEqual({ actionId: 'a1', updatedAt: 't' });
    await study.recordReview({ ...REVIEW, rBefore: 0.9, cardVersion: 2 });
    expect(requests.map((r) => (r.args as { a: object }).a)).toEqual([
      expect.objectContaining({ ...REF, rBefore: null, cardVersion: null }),
      expect.objectContaining({ ...REF, rBefore: 0.9, cardVersion: 2 }),
    ]);
  });
});

describe('undo', () => {
  it('nothing to undo is null', async () => {
    const { study, requests } = repo();
    expect(await study.undo()).toBeNull();
    expect(requests[0]!.args).toEqual({});
  });

  it('sends the action it expects, and a refusal for another one is an UndoRefusedError', async () => {
    const { study, requests } = repo(() => refusal('P0001', 'undo_refused'));
    const expected = { ...REF, action: 'answer' as const, actionId: 'a1' };
    await expect(study.undo(expected)).rejects.toBeInstanceOf(UndoRefusedError);
    expect(requests[0]!.args).toEqual({ expected });
  });
});

describe('the priorities copied to the rows', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ noteGuid: `g${i}`, ord: 0, priority: 3 as const }));

  it('in batches of 5,000, and nothing to send is no request', async () => {
    const { study, requests } = repo();
    await study.setCardPriorities(many(10_001));
    expect(requests.map((r) => [r.name, (r.args as { p: unknown[] }).p.length])).toEqual([
      ['set_card_priorities', 5000],
      ['set_card_priorities', 5000],
      ['set_card_priorities', 1],
    ]);
    const empty = repo();
    await empty.study.setCardPriorities([]);
    expect(empty.requests).toHaveLength(0);
  });

  it('a refused batch stops the ones after it', async () => {
    const { study, requests } = repo(() => refusal('42501', 'not_allowed'));
    await expect(study.setCardPriorities(many(6000))).rejects.toThrow('not_allowed');
    expect(requests).toHaveLength(1);
  });
});
