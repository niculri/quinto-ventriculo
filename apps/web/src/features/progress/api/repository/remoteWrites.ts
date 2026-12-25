// The study adapter's writes (an answer, practice, burying, suspending, flags, forgetting, undoing) and the
// reconciling of the cards' decks with the content's changes.
import { databaseError } from '@qv/schema/database';
import { STUDY_RPC } from '@qv/schema/user';
import { fromDatabase, toJson } from '../../../../shared/lib/json';
import { CardChangedError, PracticeRefusedError, UndoRefusedError } from './model';
import type { StudyRepository } from './port';
import { chunks, refs } from './remoteContext';
import type { StudyContext } from './remoteContext';

type Writes = Pick<
  StudyRepository,
  | 'recordPractice'
  | 'recordReview'
  | 'bury'
  | 'suspend'
  | 'setFlag'
  | 'setFlags'
  | 'unsuspend'
  | 'unbury'
  | 'forget'
  | 'undo'
>;

export function writes(ctx: StudyContext): Writes {
  const { client, write } = ctx;
  return {
    async recordPractice(counts) {
      const decks = counts.filter((c) => c.n > 0);
      if (!decks.length) return;
      const r = await client.call('record_practice', { p: { decks } });
      if (!r.error) return;
      // not_allowed (42501), invalid or too large (22023), the day's cap (P0001): the answer, not the network.
      if (databaseError(r.error).hasCode('42501', '22023', 'P0001')) {
        throw new PracticeRefusedError(`No se pudo guardar tu repaso: ${r.error.message}`);
      }
      ctx.fail('guardar tu repaso', r);
    },
    async recordReview(input) {
      const r = await write('record_review', {
        a: {
          ...refs([input.card])[0]!,
          expectedUpdatedAt: input.expectedUpdatedAt,
          rating: input.rating,
          queueBefore: input.queueBefore,
          interval: input.interval,
          lastInterval: input.lastInterval,
          durationMs: input.durationMs,
          rBefore: input.rBefore ?? null,
          cardVersion: input.cardVersion ?? null,
          state: input.state,
          bury: refs(input.bury),
          buriedUntil: input.buriedUntil,
        },
      });
      if (r.error) {
        if (databaseError(r.error).says('card_changed')) throw new CardChangedError();
        ctx.fail('guardar tu respuesta', r);
      }
      const saved = fromDatabase('record_review', STUDY_RPC.record_review.returns, r.data);
      return { updatedAt: saved.updatedAt, actionId: saved.actionId };
    },
    async bury(cards, until, note) {
      const r = await write('bury_cards', {
        cards: refs(cards),
        until: until.toISOString(),
        note,
      });
      if (r.error) ctx.fail('enterrar', r);
    },
    async suspend(cards, note) {
      const r = await write('suspend_cards', { cards: refs(cards), note });
      if (r.error) ctx.fail('suspender', r);
    },
    async setFlag(card, flag) {
      const r = await write('set_flag', { card: refs([card])[0]!, flag });
      if (r.error) ctx.fail('marcar la tarjeta', r);
    },
    async setFlags(cards, flag) {
      const r = await write('set_flags', { cards: refs(cards), flag });
      if (r.error) ctx.fail('marcar las tarjetas', r);
    },
    async unsuspend(cards) {
      const r = await write('unsuspend_cards', { cards: refs(cards) });
      if (r.error) ctx.fail('quitar la suspensión', r);
    },
    async unbury(cards) {
      const r = await write('unbury_cards', { cards: refs(cards) });
      if (r.error) ctx.fail('desenterrar', r);
    },
    async forget(cards, resetCounts) {
      const r = await write('forget_cards', {
        cards: refs(cards),
        reset_counts: resetCounts,
      });
      if (r.error) ctx.fail('olvidar las tarjetas', r);
    },
    async undo(expected) {
      const r = await write('undo_last_review', expected ? { expected } : {});
      if (r.error) {
        if (databaseError(r.error).says('undo_refused')) throw new UndoRefusedError();
        ctx.fail('deshacer', r);
      }
      return fromDatabase('undo_last_review', STUDY_RPC.undo_last_review.returns, r.data);
    },
  };
}

type CardSync = Pick<StudyRepository, 'cardsSyncedTo' | 'reconcileCards' | 'setCardPriorities'>;

/** What set_card_priorities() takes at once. */
const PRIORITY_BATCH = 5000;

export function cardSync(ctx: StudyContext): CardSync {
  const { client, sync } = ctx;
  return {
    async cardsSyncedTo() {
      const r = await client.rows('read_card_sync', {});
      if (r.error) ctx.fail('leer tu avance', r);
      const row = r.data[0];
      sync.seenTo = row?.synced_to ?? 0;
      // Rows a page that was behind created: from there again (reconcile_cards() takes it as the cursor).
      return row?.repair_from ?? sync.seenTo;
    },
    async reconcileCards(input) {
      const reply = await client.call('reconcile_cards', { p: input });
      if (reply.error) ctx.fail('poner al día tus tarjetas', reply);
      const r = fromDatabase('reconcile_cards', STUDY_RPC.reconcile_cards.returns, reply.data);
      const syncedTo = r.syncedTo;
      if (r.applied) sync.seenTo = syncedTo;
      return { applied: r.applied, syncedTo, changed: r.changed };
    },
    async setCardPriorities(cards) {
      for (const part of chunks(cards, PRIORITY_BATCH)) {
        const r = await client.call('set_card_priorities', { p: toJson(part) });
        if (r.error) ctx.fail('guardar las prioridades de tus tarjetas', r);
      }
    },
  };
}
