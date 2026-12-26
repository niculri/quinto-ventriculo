// The contracts of the users database's study functions that take or give `jsonb`, as their last migration writes
// them (db/tests/__tests__/user.contract.integration.test.ts runs each one in PGlite against these schemas).
import { z } from 'zod';
import { NoArgs, rpcContract } from '../database/contract';
import type { UsersContracts } from './functions';
import { CardStateRow } from './studyRows';
import {
  CardChange,
  CardKey,
  CardRef,
  CardStateFields,
  Facet,
  HomeQueue,
  PracticeCount,
  QueueName,
  PreferencesPatch,
  Priority,
  Rating,
  ReconcileResult,
  StudyPreferences,
  UndoExpected,
  UndoResult,
} from './study';

const Cards = z.object({ cards: z.array(CardRef) });
/** How many cards it changed. */
const Changed = z.number();

/** `home_counts()` as arrays, to keep 20,000 cards small: [deck, seen, hidden new, touched, suspended, recall, due]. */
const HomeCountsRow = z.object({
  decks: z
    .array(
      z.tuple([
        z.string(),
        z.number(),
        z.number(),
        z.number(),
        z.number(),
        z.number(),
        z.array(z.tuple([z.string(), z.number(), HomeQueue, z.number()])),
      ]),
    )
    .optional(),
  /** [deck, priority (2 or 3), seen, new hidden, suspended, recall]. */
  priorities: z
    .array(z.tuple([z.string(), z.literal([2, 3]), z.number(), z.number(), z.number(), z.number()]))
    .optional(),
  /** [deck, region, source, priority, seen, new hidden, suspended, recall] of the rows with a region or a source. */
  facets: z
    .array(
      z.tuple([
        z.string(),
        Facet.nullable(),
        Facet.nullable(),
        Priority,
        z.number(),
        z.number(),
        z.number(),
        z.number(),
      ]),
    )
    .optional(),
  truncated: z.boolean().optional(),
});

/** Days as `YYYY-MM-DD`: [day, deck, answers, practice], [day, cards due] and [day, test, questions answered]. */
const HeatmapRow = z.object({
  days: z.array(z.tuple([z.string(), z.string(), z.number(), z.number()])).optional(),
  due: z.array(z.tuple([z.string(), z.number()])).optional(),
  tests: z.array(z.tuple([z.string(), z.string(), z.number()])).optional(),
});

/**
 * `my_card_stats()`: cards [learning, relearning, young, mature, suspended, buried]; days [day, answers, new, learning,
 * ms, young passed, young failed, mature passed, mature failed]; hardest [guid, ord, deck, lapses, reps]; total
 * [answers, ms, days].
 */
const n = z.number();
const CardStatsRow = z.object({
  today: z.string(),
  cards: z.tuple([n, n, n, n, n, n]),
  days: z.array(z.tuple([z.string(), n, n, n, n, n, n, n, n])),
  due: z.array(z.tuple([z.string(), n])),
  overdue: n,
  hardest: z.array(z.tuple([z.string(), n, z.string(), n, n])),
  total: z.tuple([n, n, n]),
});

const ReviewPayload = CardRef.extend({
  expectedUpdatedAt: z.string().nullable(),
  rating: Rating,
  queueBefore: QueueName,
  interval: z.number(),
  lastInterval: z.number(),
  durationMs: z.number(),
  rBefore: z.number().nullable(),
  cardVersion: z.number().nullable(),
  state: CardStateFields,
  bury: z.array(CardRef),
  buriedUntil: z.string().nullable(),
});

export const STUDY_RPC = {
  card_states_of_decks: rpcContract(
    z.object({ p_deck_ids: z.array(z.string()) }),
    z.array(CardStateRow),
  ),
  home_counts: rpcContract(
    z.object({
      p_deck_ids: z.array(z.string()),
      p_until: z.string(),
      p_decay: z.record(z.string(), z.number()).optional(),
    }),
    HomeCountsRow,
  ),
  study_heatmap: rpcContract(
    z.object({
      p_deck_ids: z.array(z.string()).optional(),
      p_quiz_ids: z.array(z.string()).optional(),
    }),
    HeatmapRow,
  ),
  my_card_stats: rpcContract(
    z.object({ p_deck_ids: z.array(z.string()).optional() }),
    CardStatsRow,
  ),
  record_practice: rpcContract(
    z.object({ p: z.object({ decks: z.array(PracticeCount) }) }),
    z.object({ day: z.string().nullable(), practice: z.number(), capped: z.boolean() }),
  ),
  record_review: rpcContract(
    z.object({ a: ReviewPayload }),
    z.object({ actionId: z.string(), updatedAt: z.string() }),
  ),
  bury_cards: rpcContract(
    Cards.extend({ until: z.string(), note: z.boolean().optional() }),
    Changed,
  ),
  suspend_cards: rpcContract(Cards.extend({ note: z.boolean().optional() }), Changed),
  set_flag: rpcContract(z.object({ card: CardRef, flag: z.number() }), z.null()),
  set_flags: rpcContract(Cards.extend({ flag: z.number() }), Changed),
  unsuspend_cards: rpcContract(Cards, Changed),
  unbury_cards: rpcContract(Cards, Changed),
  forget_cards: rpcContract(Cards.extend({ reset_counts: z.boolean().optional() }), Changed),
  set_card_priorities: rpcContract(
    z.object({
      p: z.array(
        CardKey.extend({
          priority: Priority,
          region: Facet.nullable().optional(),
          source: Facet.nullable().optional(),
        }),
      ),
    }),
    Changed,
  ),
  // Without `expected` (the card browser) it undoes the last action; with it, only that one.
  undo_last_review: rpcContract(
    NoArgs.or(z.object({ expected: UndoExpected })),
    UndoResult.nullable(),
  ),
  save_study_preferences: rpcContract(z.object({ p: PreferencesPatch }), StudyPreferences),
  reconcile_cards: rpcContract(
    z.object({
      p: z.object({ since: z.number(), upTo: z.number(), changes: z.array(CardChange) }),
    }),
    ReconcileResult,
  ),
} satisfies UsersContracts;
