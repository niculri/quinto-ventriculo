// Publishing and undoing from the panel: the start, the batches of the atlas, the finish and discarding a task half
// done. The database checks everything again in each call.
import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  CONTENT_SCHEMA_VERSION,
  PublishFinishRequest,
  PublishRequest,
  ReleaseTaskRequest,
  RevertRequest,
} from '@qv/schema';
import type {
  PublishResponse,
  PublishStarted,
  ReleaseTask,
  RevertOutcome,
  RevertResult,
} from '@qv/schema';
import { API_ROUTES as R } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AnnouncementRepository } from '../../ports/announcements';
import type { Refused, TaskKind } from '../../ports/releases';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';
import { forgettingReleases } from '../../services/contentVersion';
import { publishRefusal, revertRefusal } from '../../services/releases';

/** The release already went out: an announcement that could not be saved is told, not a failed publication. */
async function saveAnnouncement(
  repo: AnnouncementRepository,
  input: Parameters<AnnouncementRepository['save']>[0],
): Promise<'saved' | 'failed'> {
  try {
    return (await repo.save(input)) === 'release' ? 'failed' : 'saved';
  } catch (error) {
    console.error(error);
    return 'failed';
  }
}

const body = (c: Context<AppEnv>): Promise<unknown> => c.req.json<unknown>().catch(() => null);

const invalid = (c: Context<AppEnv>, kind: TaskKind) =>
  c.json(
    apiError(
      'invalid_release',
      kind === 'publish' ? 'Esa publicación no es válida.' : 'Esa publicación no existe.',
    ),
    400,
  );

function refused(c: Context<AppEnv>, kind: TaskKind, r: Refused) {
  const refusal = (kind === 'publish' ? publishRefusal : revertRefusal)(r.reason, r.detail);
  return c.json(refusal.body, refusal.status);
}

export function releaseTasksRoutes({ deps, mw, services }: AppContext) {
  const routes = new Hono<AppEnv>();
  const panel = [mw.session, mw.releasesAdmin] as const;
  const releases = forgettingReleases(deps.releases, services.contentVersion);

  routes.post(R.publishRelease.pattern, ...panel, async (c) => {
    const input = PublishRequest.safeParse(await body(c));
    if (!input.success) return invalid(c, 'publish');
    const r = await releases.publish({
      ...input.data,
      schemaVersion: CONTENT_SCHEMA_VERSION,
      // The announcement is read and edited in the popup that publishes: no mark of its own.
      marks: [],
      by: c.get('user').email,
    });
    return r.ok ? c.json(r.result satisfies PublishStarted) : refused(c, 'publish', r);
  });

  routes.post(R.revertRelease.pattern, ...panel, async (c) => {
    const input = RevertRequest.safeParse(await body(c));
    if (!input.success) return invalid(c, 'revert');
    const r = await releases.revert(input.data.id, c.get('user').email);
    return r.ok ? c.json(r.result satisfies RevertOutcome) : refused(c, 'revert', r);
  });

  const taskRoute = (kind: TaskKind, action: 'step' | 'discard') => async (c: Context<AppEnv>) => {
    const input = ReleaseTaskRequest.safeParse(await body(c));
    if (!input.success) return invalid(c, kind);
    const r = await releases[action](kind, input.data.id, c.get('user').email);
    return r.ok ? c.json(r.result satisfies ReleaseTask) : refused(c, kind, r);
  };
  routes.post(R.publishStep.pattern, ...panel, taskRoute('publish', 'step'));
  routes.post(R.publishDiscard.pattern, ...panel, taskRoute('publish', 'discard'));
  routes.post(R.revertStep.pattern, ...panel, taskRoute('revert', 'step'));
  routes.post(R.revertDiscard.pattern, ...panel, taskRoute('revert', 'discard'));

  routes.post(R.publishFinish.pattern, ...panel, async (c) => {
    const input = PublishFinishRequest.safeParse(await body(c));
    if (!input.success) return invalid(c, 'publish');
    const by = c.get('user').email;
    const r = await releases.publishFinish(input.data.id, by);
    if (!r.ok) return refused(c, 'publish', r);
    const { announcement } = input.data;
    const saved = announcement
      ? await saveAnnouncement(deps.announcements, { ...announcement, releaseId: r.result.id, by })
      : 'none';
    return c.json({ ...r.result, announcement: saved } satisfies PublishResponse);
  });

  routes.post(R.revertFinish.pattern, ...panel, async (c) => {
    const input = ReleaseTaskRequest.safeParse(await body(c));
    if (!input.success) return invalid(c, 'revert');
    const r = await releases.revertFinish(input.data.id, c.get('user').email);
    return r.ok ? c.json(r.result satisfies RevertResult) : refused(c, 'revert', r);
  });

  return routes;
}
