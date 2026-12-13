// Zod schemas of the usage events of a student (pages, notes read, study sessions and the atlas) and their function.
import { z } from 'zod';
import { DeckId } from '../anki/flashcards';
import { ACTIVITY_LIMITS, DEVICES } from '../constants/activity';
import { Slug } from '../content/content';
import { rpcContract } from '../database/contract';
import { PlateBookId, PlateId } from '../plates/plates';
import type { UsersContracts } from './functions';

const When = { at: z.iso.datetime({ offset: true }), device: z.enum(DEVICES) };
const Seconds = z.number().int().min(0).max(86_400);

export const ActivityEvent = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('page_view'),
      ...When,
      path: z
        .string()
        .max(300)
        .regex(/^\/[^?#\p{Cc}]*$/u),
    })
    .strict(),
  z
    .object({
      kind: z.literal('note_read'),
      ...When,
      note: Slug.max(120),
      visit: z.uuid(),
      seconds: Seconds,
    })
    .strict(),
  z
    .object({
      kind: z.literal('study_session'),
      ...When,
      deck: DeckId,
      visit: z.uuid(),
      cards: z.number().int().min(0).max(10_000),
      seconds: Seconds,
      /** An assessment's final review, not studying the deck. */
      final: z.boolean(),
      /** This part ended because nothing was left, not because the student left. */
      finished: z.boolean(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('atlas_search'),
      ...When,
      books: z.array(PlateBookId).max(20),
      results: z.number().int().min(0).max(1_000_000),
    })
    .strict(),
  z.object({ kind: z.literal('plate_open'), ...When, plate: PlateId }).strict(),
]);
export type ActivityEvent = z.infer<typeof ActivityEvent>;

export const ActivityBatch = z.object({
  events: z.array(ActivityEvent).min(1).max(ACTIVITY_LIMITS.perCall),
});
export type ActivityBatch = z.infer<typeof ActivityBatch>;

export const ACTIVITY_RPC = {
  /** How many events it kept: 0 without the privacy policy that announces them accepted. */
  record_activity: rpcContract(z.object({ p: ActivityBatch }), z.number().int().nonnegative()),
} satisfies UsersContracts;
