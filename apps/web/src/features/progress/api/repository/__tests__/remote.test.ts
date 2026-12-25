// Tests the study adapter's reads of card states and of the review log: the decks' cards in one call, in pieces of the
// database's cap, what a row reads as, and what each read says when it is refused.
import { describe, expect, it } from 'vitest';
import { CARDS_OF_DECKS_MAX, remoteStudyRepository } from '../';
import type { StudyRepository } from '../';
import { answeredClient, refusal } from '../../../../../test/studentData';

const row = (note_guid: string, deck_id: string) => ({
  note_guid,
  ord: 0,
  deck_id,
  phase: 'review',
  interday: true,
  remaining_steps: 0,
  due: '2026-11-12T09:00:00+00:00',
  interval: 3,
  stability: 4.5,
  difficulty: 6,
  reps: 3,
  lapses: 1,
  last_review: '2026-11-09T12:00:00+00:00',
  flag: 0,
  suspended: false,
  buried_until: null,
  leech: false,
  updated_at: '2026-11-09T12:00:00.123456+00:00',
  retired_at: null,
});

function repo(body: unknown = []) {
  const { client, requests } = answeredClient(() => ({ body }));
  return { study: remoteStudyRepository(client), requests };
}

describe('cards(deckIds)', () => {
  it('one call for the decks of an assessment, its rows as cards', async () => {
    const gymkana = { ...row('b', '2'), priority: 2, region: 'mano', source: 'Atlas' };
    const { study, requests } = repo([row('a', '1'), gymkana]);
    const [plain, placed] = await study.cards(['1', '2', '3']);
    expect(requests.map((r) => [r.name, r.args])).toEqual([
      ['card_states_of_decks', { p_deck_ids: ['1', '2', '3'] }],
    ]);
    expect(plain).toMatchObject({ noteGuid: 'a', deckId: '1', phase: 'review', lapses: 1 });
    expect(plain!.due).toBe('2026-11-12T09:00:00.000Z');
    // Kept as the database wrote it.
    expect(plain!.updatedAt).toBe('2026-11-09T12:00:00.123456+00:00');
    for (const key of ['priority', 'region', 'source']) expect(plain).not.toHaveProperty(key);
    expect(placed).toMatchObject({ priority: 2, region: 'mano', source: 'Atlas' });
  });

  it('nothing to ask for no decks; a very long list in pieces of the database’s cap', async () => {
    const { study, requests } = repo();
    expect(await study.cards([])).toEqual([]);
    expect(requests).toEqual([]);
    await study.cards(Array.from({ length: CARDS_OF_DECKS_MAX + 1 }, (_, i) => String(i)));
    expect(requests.map((r) => (r.args as { p_deck_ids: string[] }).p_deck_ids.length)).toEqual([
      CARDS_OF_DECKS_MAX,
      1,
    ]);
  });
});

const SINCE = new Date('2026-11-10T07:00:00Z');

const REFUSED: [string, (s: StudyRepository) => Promise<unknown>][] = [
  ['leer tu avance en el mazo', (s) => s.cards(['d1'])],
  ['leer tu avance', (s) => s.allCards()],
  ['leer el historial de la tarjeta', (s) => s.cardLog({ noteGuid: 'g1', ord: 0 })],
  ['leer tus repasos', (s) => s.ratedSince(SINCE)],
  ['leer tus repasos de ese día', (s) => s.ratedBetween(SINCE, SINCE)],
  ['leer tus tarjetas introducidas', (s) => s.firstAnswersSince(SINCE)],
  ['leer tus repasos de hoy', (s) => s.answersSince(SINCE)],
];

describe('a refused read', () => {
  it.each(REFUSED)('«No se pudo %s» with the database’s message', async (what, call) => {
    const { client } = answeredClient(() => refusal('42501', 'not_allowed'));
    await expect(call(remoteStudyRepository(client))).rejects.toThrow(
      `No se pudo ${what}: not_allowed`,
    );
  });
});
