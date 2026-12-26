// The content database's `jsonb` as the Worker reads it: the contracts of the functions it calls and parses, and the
// `jsonb` columns it selects (db/tests/__tests__/content.contract.integration.test.ts runs them in PGlite).
import { z } from 'zod';
import type { Database } from '@qv/db-types/content';
import { CardChanges, CardDetail } from '../anki/flashcards';
import { CardIndexRecord } from '../anki/browseIndex';
import { QuizDetail } from '../quiz/quizzes';
import {
  PublishResult,
  PublishStarted,
  ReleaseCheckInputs,
  ReleaseChecks,
  ReleaseLog,
  ReleaseMark,
  ReleaseMarkId,
  ReleaseTask,
  ReleaseTextPage,
  RevertOutcome,
  RevertResult,
} from '../release/release';
import { Announcement, AnnouncementRow } from '../release/announcements';
import { PlateBook } from '../plates/plates';
import { NoArgs, rpcContract } from '../database/contract';
import type { RpcContract } from '../database/contract';

type ContentContracts = Partial<Record<keyof Database['public']['Functions'], RpcContract>>;

/** As `site_settings()` builds it; the Worker turns `updatedAt` into ISO before `SiteSettings`. */
const SiteSettingsRow = z.object({
  hideEmptySemesters: z.boolean(),
  /** A database before the switch for courses does not send it. */
  hiddenCourses: z.array(z.string()).default([]),
  updatedAt: z.string().nullable(),
  updatedBy: z.string().nullable(),
});

const TaskInput = z.object({ p: z.object({ id: z.number(), by: z.string() }) });

const PublishInput = z.object({
  fingerprint: z.string(),
  title: z.string(),
  schemaVersion: z.number(),
  checks: ReleaseChecks,
  marks: z.array(ReleaseMarkId),
  by: z.string(),
});

/** The functions whose answer goes out as a stream (release_items, quiz_section, anki_deck_detail…) have none here. */
export const CONTENT_RPC = {
  site_settings: rpcContract(NoArgs, SiteSettingsRow),
  set_site_settings: rpcContract(
    z.object({
      p: z.object({
        hideEmptySemesters: z.boolean().optional(),
        hiddenCourses: z.array(z.string()).optional(),
        by: z.string(),
      }),
    }),
    SiteSettingsRow,
  ),
  unpublish_log_entries: rpcContract(
    z.object({ max_entries: z.number().optional() }),
    z.object({ total: z.number(), entries: z.array(z.object({ doneAt: z.string() })) }),
  ),
  anki_browse_indexes: rpcContract(NoArgs, z.array(CardIndexRecord)),
  plate_books: rpcContract(NoArgs, z.array(PlateBook)),
  quiz_detail: rpcContract(z.object({ quiz_id: z.string() }), QuizDetail.nullable()),
  anki_card: rpcContract(
    z.object({ note_guid: z.string(), card_ord: z.number() }),
    CardDetail.nullable(),
  ),
  anki_card_changes_since: rpcContract(
    z.object({ since: z.number(), max_rows: z.number().optional() }),
    CardChanges,
  ),
  release_check_inputs: rpcContract(NoArgs, ReleaseCheckInputs),
  release_texts: rpcContract(
    z.object({ after_key: z.string().nullable(), max_rows: z.number() }),
    ReleaseTextPage,
  ),
  release_media: rpcContract(
    z.object({ after_key: z.string().nullable(), max_rows: z.number() }),
    z.object({ keys: z.array(z.string()), next: z.string().nullable() }),
  ),
  set_release_mark: rpcContract(
    z.object({
      fingerprint: z.string(),
      mark: ReleaseMarkId,
      checked: z.boolean(),
      checked_by: z.string(),
    }),
    z.array(ReleaseMark),
  ),
  publish_release: rpcContract(z.object({ p: PublishInput }), PublishStarted),
  publish_release_step: rpcContract(TaskInput, ReleaseTask),
  publish_release_finish: rpcContract(TaskInput, PublishResult),
  publish_release_discard: rpcContract(TaskInput, ReleaseTask),
  revert_release: rpcContract(TaskInput, RevertOutcome),
  revert_release_step: rpcContract(TaskInput, ReleaseTask),
  revert_release_finish: rpcContract(TaskInput, RevertResult),
  revert_release_discard: rpcContract(TaskInput, ReleaseTask),
  release_task: rpcContract(NoArgs, ReleaseTask.nullable()),
  plates_status: rpcContract(NoArgs, z.object({ updating: z.boolean() })),
  release_log: rpcContract(z.object({ max_rows: z.number().optional() }), ReleaseLog),
  save_announcement: rpcContract(
    z.object({
      p: z.object({
        releaseId: z.number().nullable(),
        kind: z.string(),
        title: z.string(),
        body: z.string(),
        items: z.array(z.object({ courseId: z.string(), assessmentId: z.string().nullable() })),
        by: z.string(),
      }),
    }),
    AnnouncementRow,
  ),
  withdraw_announcement: rpcContract(
    z.object({ p: z.object({ id: z.number(), by: z.string() }) }),
    AnnouncementRow,
  ),
  announcements_feed: rpcContract(
    z.object({ at: z.string(), max_rows: z.number().optional() }),
    z.array(Announcement),
  ),
  admin_announcements: rpcContract(
    z.object({ max_rows: z.number().optional() }),
    z.array(AnnouncementRow),
  ),
} satisfies ContentContracts;

/** `notes.document`: what an article adds to its columns (a note saved before some of these lacks them). */
export const NoteDocument = z
  .object({
    sources: z.array(z.string()).optional(),
    html: z.string().optional(),
    toc: z.array(z.unknown()).optional(),
    createdOn: z.string().optional(),
    header: z.unknown().optional(),
    practice: z.unknown().optional(),
    group: z.unknown().optional(),
  })
  .nullable();
export type NoteDocument = z.infer<typeof NoteDocument>;

/** `anki_note_types.templates`: the catalog only takes their names. */
export const NoteTypeTemplates = z.array(z.object({ name: z.string() }));

/** The `name, config` rows of `anki_presets`. */
export const PresetRows = z.array(
  z.object({ name: z.string(), config: z.record(z.string(), z.unknown()) }),
);
