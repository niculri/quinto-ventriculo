// The release of the draft (summary, items, marks, publish and revert) in the content database, with the service key.
import type { Database } from '@qv/db-types/content';
import {
  PublishResult,
  PublishStarted,
  ReleaseLog,
  ReleaseMark,
  ReleaseTask,
  RevertOutcome,
  RevertResult,
} from '@qv/schema';
import { CONTENT_RPC } from '@qv/schema/content';
import { databaseError } from '@qv/schema/database';
import type { DbErrorLike } from '@qv/schema/database';
import type { Refused, ReleaseRepository } from '../../ports/releases';
import { contentClient } from './client';
import type { ContentClient } from './client';
import { fromDatabase } from './json';
import { rawRpcOf } from './rawRpc';
import type { RawRpc } from './rawRpc';

type Functions = Database['public']['Functions'];

/** In `public`: the `release_*` functions read the draft themselves. */
export function supabaseReleaseRepository(
  url: string,
  serviceKey: string,
  client: ContentClient = contentClient(url, serviceKey),
  rawRpc: RawRpc<'public'> = rawRpcOf(url, serviceKey),
): ReleaseRepository {
  const db = client;
  return {
    summaryJson: () => rawRpc('release_reading', { reading: 'summary' }),
    browseIndexesJson: () => rawRpc('release_browse_index_changes', {}),
    platesJson: () => rawRpc('release_reading', { reading: 'plates' }),
    curriculumJson: () => rawRpc('release_curriculum_changes', {}),
    itemsJson: (assessment, kind, after) =>
      rawRpc('release_items', { assessment, kind, after_key: after, max_rows: 200 }),
    async checkInputs() {
      const r = await db.rpc('release_reading', { reading: 'inputs' });
      if (!r.error) {
        return fromDatabase('release_reading', CONTENT_RPC.release_check_inputs.returns, r.data);
      }
      if (!databaseError(r.error).hasCode('PGRST202')) {
        throw new Error(`Content database (release_reading): ${r.error.message}`);
      }
      return pagedCheckInputs(db);
    },
    async setMark(fingerprint, mark, checked, by) {
      const r = await db.rpc('set_release_mark', { fingerprint, mark, checked, checked_by: by });
      if (r.error) {
        if (databaseError(r.error).hasCode('P0409')) return 'stale';
        throw new Error(`Content database (set_release_mark): ${r.error.message}`);
      }
      return fromDatabase('set_release_mark', CONTENT_RPC.set_release_mark.returns, r.data).map(
        (m) => ReleaseMark.parse(m),
      );
    },
    taskJson: () => rawRpc('release_task', {}),
    async announcementJson() {
      const r = await db.rpc('release_announcement');
      if (!r.error) return JSON.stringify(r.data);
      // (a database before the suggested announcement)
      if (databaseError(r.error).hasCode('PGRST202')) return 'null';
      throw new Error(`Content database (release_announcement): ${r.error.message}`);
    },
    async publish(input) {
      const r = await db.rpc('publish_release', { p: input });
      if (r.error) return refusedOr('publish_release', r.error);
      return { ok: true, result: PublishStarted.parse(r.data) };
    },
    async revert(id, by) {
      const r = await db.rpc('revert_release', { p: { id, by } });
      if (r.error) return refusedOr('revert_release', r.error);
      return { ok: true, result: RevertOutcome.parse(r.data) };
    },
    async step(kind, id, by) {
      const fn = kind === 'publish' ? 'publish_release_step' : 'revert_release_step';
      const r = await db.rpc(fn, { p: { id, by } });
      if (r.error) return refusedOr(fn, r.error);
      return { ok: true, result: ReleaseTask.parse(r.data) };
    },
    async discard(kind, id, by) {
      const fn = kind === 'publish' ? 'publish_release_discard' : 'revert_release_discard';
      const r = await db.rpc(fn, { p: { id, by } });
      if (r.error) return refusedOr(fn, r.error);
      return { ok: true, result: ReleaseTask.parse(r.data) };
    },
    async publishFinish(id, by) {
      const r = await db.rpc('publish_release_finish', { p: { id, by } });
      if (r.error) return refusedOr('publish_release_finish', r.error);
      return { ok: true, result: PublishResult.parse(r.data) };
    },
    async revertFinish(id, by) {
      const r = await db.rpc('revert_release_finish', { p: { id, by } });
      if (r.error) return refusedOr('revert_release_finish', r.error);
      return { ok: true, result: RevertResult.parse(r.data) };
    },
    async log() {
      const r = await db.rpc('release_log', { max_rows: 50 });
      if (r.error) throw new Error(`Content database (release_log): ${r.error.message}`);
      return ReleaseLog.parse(r.data);
    },
  };
}

const FALLBACK_PAGE = 1000;

async function allPages<T>(
  read: (after: string | null) => Promise<{ items: T[]; next: string | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let after: string | null = null; ; ) {
    const page = await read(after);
    out.push(...page.items);
    after = page.next;
    if (!after) return out;
  }
}

/**
 * For a database without release_reading() yet: every page of release_texts() and release_media(), the biggest
 * they give. Each page compares the whole draft again, so this is the slow way.
 */
async function pagedCheckInputs(db: ContentClient) {
  // `after_key` is null on the first page: SQL takes it, the generated types leave null out of every argument.
  const args = (after: string | null) =>
    ({ after_key: after, max_rows: FALLBACK_PAGE }) as Functions['release_texts']['Args'];
  const texts = await allPages(async (after) => {
    const r = await db.rpc('release_texts', args(after));
    if (r.error) throw new Error(`Content database (release_texts): ${r.error.message}`);
    return fromDatabase('release_texts', CONTENT_RPC.release_texts.returns, r.data);
  });
  const media = await allPages(async (after) => {
    const r = await db.rpc('release_media', args(after));
    if (r.error) throw new Error(`Content database (release_media): ${r.error.message}`);
    const page = fromDatabase('release_media', CONTENT_RPC.release_media.returns, r.data);
    return { items: page.keys, next: page.next };
  });
  return { texts, media };
}

/** «publish_release: marks» with SQLSTATE P0409 or P0422 is a refusal; anything else is a database error. */
function refusedOr(fn: string, raw: DbErrorLike): Refused {
  const error = databaseError(raw);
  // (a batch that finds the rows not where the plan left them says so as release_batch)
  const reason = error.refusal(fn) ?? error.refusal('release_batch');
  if (!reason || !error.hasCode('P0409', 'P0422')) {
    throw new Error(`Content database (${fn}): ${error.message}`);
  }
  return { ok: false, reason, detail: error.details };
}
