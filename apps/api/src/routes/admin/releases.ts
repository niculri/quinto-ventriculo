// The panel's «Publicaciones»: the draft's summary, its items, marks, publishing and undoing.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { CONTENT_SCHEMA_VERSION, PublishRequest, RevertRequest } from '@qv/schema';
import type {
  PublishResponse,
  ReleaseCheckResult,
  ReleaseLog,
  ReleaseMarks,
  RevertResult,
} from '@qv/schema';
import { API_ROUTES as R, ReleaseItemsQuery, ReleaseMarkRequest } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AnnouncementRepository } from '../../ports/announcements';
import type { ReleaseRepository } from '../../ports/releases';
import type { AppEnv } from '../../env';
import { JSON_TYPE, apiError } from '../../http';
import { forgettingReleases } from '../../services/contentVersion';
import { releaseChecks } from '../../services/releaseChecks';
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

const text = async (body: string | ReadableStream<Uint8Array>) =>
  typeof body === 'string' ? body : new Response(body).text();

/** Publishes and then saves its announcement, if it brings one: the database checks again the fingerprint, the marks,
 * the content version and the review list, in one transaction. */
function publishWith(releases: ReleaseRepository, announcements: AnnouncementRepository) {
  return async (c: Context<AppEnv>) => {
    const body = PublishRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) {
      return c.json(apiError('invalid_release', 'Esa publicación no es válida.'), 400);
    }
    const { announcement, ...release } = body.data;
    const by = c.get('user').email;
    const r = await releases.publish({
      ...release,
      schemaVersion: CONTENT_SCHEMA_VERSION,
      // The announcement is read and edited in the popup that publishes: no mark of its own.
      marks: [],
      by,
    });
    if (!r.ok) {
      const refusal = publishRefusal(r.reason, r.detail);
      return c.json(refusal.body, refusal.status);
    }
    const saved = announcement
      ? await saveAnnouncement(announcements, { ...announcement, releaseId: r.result.id, by })
      : 'none';
    return c.json({ ...r.result, announcement: saved } satisfies PublishResponse);
  };
}

export function releasesRoutes({ deps, mw, services }: AppContext) {
  const routes = new Hono<AppEnv>();
  const panel = [mw.session, mw.releasesAdmin] as const;
  const releases = forgettingReleases(deps.releases, services.contentVersion);

  routes.get(R.release.pattern, ...panel, async (c) => {
    const [summary, indexes, plates] = await Promise.all([
      deps.releases.summaryJson(),
      deps.releases.browseIndexesJson(),
      deps.releases.platesJson(),
    ]);
    const summaryText = await text(summary);
    const indexText = await text(indexes);
    const platesText = await text(plates);
    return c.body(
      `{"supportedSchemaVersion":${CONTENT_SCHEMA_VERSION},"summary":${summaryText},"browseIndexes":${indexText},"plates":${platesText}}`,
      200,
      JSON_TYPE,
    );
  });

  routes.get(R.releaseItems.pattern, ...panel, async (c) => {
    const query = ReleaseItemsQuery.safeParse({
      kind: c.req.query('kind'),
      assessment: c.req.query('assessment'),
      after: c.req.query('after'),
    });
    if (!query.success) {
      return c.json(apiError('invalid_release', 'Esa parte de la publicación no existe.'), 400);
    }
    const { assessment, kind, after } = query.data;
    return c.body(await deps.releases.itemsJson(assessment, kind, after ?? null), 200, JSON_TYPE);
  });

  routes.get(R.releaseChecks.pattern, ...panel, async (c) =>
    c.json((await releaseChecks(deps.releases, deps.media)) satisfies ReleaseCheckResult),
  );

  routes.put(R.releaseMarks.pattern, ...panel, async (c) => {
    const body = ReleaseMarkRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(apiError('invalid_mark', 'Esa marca no existe.'), 400);
    const { fingerprint, mark, checked } = body.data;
    const marks = await deps.releases.setMark(fingerprint, mark, checked, c.get('user').email);
    if (marks === 'stale') {
      return c.json(
        apiError('release_changed', 'El borrador cambió: revisa de nuevo lo que trae.'),
        409,
      );
    }
    return c.json({ marks } satisfies ReleaseMarks);
  });

  routes.post(R.publishRelease.pattern, ...panel, publishWith(releases, deps.announcements));

  routes.post(R.revertRelease.pattern, ...panel, async (c) => {
    const body = RevertRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) {
      return c.json(apiError('invalid_release', 'Esa publicación no existe.'), 400);
    }
    const r = await releases.revert(body.data.id, c.get('user').email);
    if (r.ok) return c.json(r.result satisfies RevertResult);
    const refusal = revertRefusal(r.reason, r.detail);
    return c.json(refusal.body, refusal.status);
  });

  routes.get(R.releaseLog.pattern, ...panel, async (c) =>
    c.json((await deps.releases.log()) satisfies ReleaseLog),
  );

  return routes;
}
