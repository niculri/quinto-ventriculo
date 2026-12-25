// What every part of the study adapter shares: the client, how a refusal becomes the error the student reads, the
// writes that carry the card sync and a card state from its row.
import { databaseError } from '@qv/schema/database';
import type { DbErrorLike } from '@qv/schema/database';
import type { CardStateRow } from '@qv/schema/user';
import type { StudentDataClient } from '../../../../shared/lib/studentData';
import { ConnectionError } from './model';
import type { CardRef, StoredCard } from './model';

/**
 * No reply (0, also a request out of time), one that says «later», or a 401: the token ran out with no connection to renew it and the request went without a session.
 * None tells anything of what was asked. A session that is really over takes the student to the sign-in page.
 */
const NO_ANSWER: ReadonlySet<number> = new Set([
  0, 401, 408, 429, 502, 503, 504, 520, 521, 522, 523, 524,
]);

export const iso = (t: string | null) => (t === null ? null : new Date(t).toISOString());

/** A list that comes as `null`: an aggregate with nothing to add. */
export const listOf = <T>(list: T[] | null): T[] => list ?? [];

export function fromRow(r: CardStateRow): StoredCard {
  return {
    noteGuid: r.note_guid,
    ord: r.ord,
    deckId: r.deck_id,
    phase: r.phase,
    interday: r.interday,
    remainingSteps: r.remaining_steps,
    due: iso(r.due),
    interval: r.interval,
    stability: r.stability,
    difficulty: r.difficulty,
    reps: r.reps,
    lapses: r.lapses,
    lastReview: iso(r.last_review),
    flag: r.flag,
    suspended: r.suspended,
    buriedUntil: iso(r.buried_until),
    leech: r.leech,
    // Kept as the database wrote it: the answer sends it back to check nobody changed the card.
    updatedAt: r.updated_at,
    retiredAt: iso(r.retired_at ?? null),
    // Null until the web copies the card's.
    ...(r.priority ? { priority: r.priority } : {}),
    // Only a gymkana's cards have them, copied as the priority is.
    ...(r.region ? { region: r.region } : {}),
    ...(r.source ? { source: r.source } : {}),
  };
}

export const refs = (cards: CardRef[]) =>
  cards.map((c) => ({ noteGuid: c.noteGuid, ord: c.ord, deckId: c.deckId }));

export const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size),
  );

/** What came back of a request that failed. */
interface Failed {
  error: DbErrorLike;
  status: number;
}

export interface StudyContext {
  client: StudentDataClient;
  /** Typed as a property, so that a call narrows what follows it (TypeScript only does it then). */
  fail: (what: string, reply: Failed) => never;
  write: ReturnType<typeof writerOf>;
  /** Up to which content change this page has its cards' decks; null until it read it. */
  sync: { seenTo: number | null };
}

// Each write says up to which content change this page has its cards' decks: if another tab is ahead, the database
// marks the rows it creates to be reconciled again.
function writerOf(
  client: StudentDataClient,
  sync: { seenTo: number | null },
): StudentDataClient['call'] {
  return (fn, args) => client.call(fn, args, { cardSync: sync.seenTo });
}

export function studyContext(client: StudentDataClient): StudyContext {
  const fail: StudyContext['fail'] = (what, { error: e, status }) => {
    if (NO_ANSWER.has(status)) throw new ConnectionError(what);
    const error = databaseError(e);
    if (error.says('quota_exceeded')) {
      throw new Error(
        error.details === 'changes'
          ? `No se pudo ${what}: llegaste al máximo de cambios de un día. Sigue mañana.`
          : `No se pudo ${what}: llegaste al máximo que se puede guardar.`,
      );
    }
    throw new Error(`No se pudo ${what}: ${e.message}`);
  };
  const sync: StudyContext['sync'] = { seenTo: null };
  return { client, fail, write: writerOf(client, sync), sync };
}
