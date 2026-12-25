// The study adapter's reads of card states and of the review log.
import { STUDY_RPC } from '@qv/schema/user';
import { fromDatabase } from '../../../../shared/lib/json';
import type { StudyRepository } from './port';
import { chunks, fromRow } from './remoteContext';
import type { StudyContext } from './remoteContext';

export const CARDS_OF_DECKS_MAX = 5000;

const CardStateRows = STUDY_RPC.card_states_of_decks.returns;

type CardReads = Pick<StudyRepository, 'cards' | 'allCards' | 'cardLog'>;

export function cardReads(ctx: StudyContext): CardReads {
  const { client } = ctx;
  return {
    // The decks of an assessment or a course in one call (card_states_of_decks()), only the student's rows of them.
    async cards(deckIds) {
      const parts = await Promise.all(
        chunks(deckIds, CARDS_OF_DECKS_MAX).map(async (ids) => {
          const r = await client.call('card_states_of_decks', { p_deck_ids: ids });
          if (r.error) ctx.fail('leer tu avance en el mazo', r);
          return fromDatabase('card_states_of_decks', CardStateRows, r.data);
        }),
      );
      return parts.flat().map(fromRow);
    },
    async allCards() {
      const r = await client.rows('read_cards', {});
      if (r.error) ctx.fail('leer tu avance', r);
      return r.data.map(fromRow);
    },
    async cardLog(card) {
      const reply = await client.rows('read_card_log', { note_guid: card.noteGuid, ord: card.ord });
      if (reply.error) ctx.fail('leer el historial de la tarjeta', reply);
      return reply.data.map((r) => ({
        action: r.action,
        reviewedAt: new Date(r.reviewed_at).toISOString(),
        rating: r.rating,
        queueBefore: r.queue_before,
        phaseBefore: r.phase_before,
        phaseAfter: r.phase_after,
        interval: r.interval,
        stability: r.stability_after,
        difficulty: r.difficulty_after,
        durationMs: r.duration_ms,
      }));
    },
  };
}

type LogReads = Pick<
  StudyRepository,
  'ratedSince' | 'ratedBetween' | 'firstAnswersSince' | 'answersSince'
>;

export function logReads(ctx: StudyContext): LogReads {
  const { client } = ctx;
  return {
    async ratedSince(since) {
      const reply = await client.rows('read_ratings', { since: since.toISOString() });
      if (reply.error) ctx.fail('leer tus repasos', reply);
      return reply.data.map((r) => ({
        noteGuid: r.note_guid,
        ord: r.ord,
        rating: r.rating,
        reviewedAt: new Date(r.reviewed_at).toISOString(),
      }));
    },
    async ratedBetween(from, to) {
      const between = { since: from.toISOString(), until: to.toISOString() };
      const reply = await client.rows('read_ratings', between);
      if (reply.error) ctx.fail('leer tus repasos de ese día', reply);
      return reply.data.map((r) => ({
        noteGuid: r.note_guid,
        ord: r.ord,
        deckId: r.deck_id,
        rating: r.rating,
        reviewedAt: new Date(r.reviewed_at).toISOString(),
      }));
    },
    async firstAnswersSince(since) {
      const reply = await client.call('first_answers_since', { since: since.toISOString() });
      if (reply.error) ctx.fail('leer tus tarjetas introducidas', reply);
      return reply.data.map((r) => ({
        noteGuid: r.note_guid,
        ord: r.ord,
        at: new Date(r.first_at).toISOString(),
      }));
    },
    async answersSince(since) {
      const reply = await client.rows('read_answers', { since: since.toISOString() });
      if (reply.error) ctx.fail('leer tus repasos de hoy', reply);
      return reply.data.map((r) => ({ deckId: r.deck_id, queueBefore: r.queue_before }));
    },
  };
}
