// The panel's «Publicaciones»: the draft's summary with the task half done and the suggested announcement, its items,
// marks and the log.
import { Hono } from 'hono';
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import type { ReleaseCheckResult, ReleaseLog, ReleaseMarks } from '@qv/schema';
import { API_ROUTES as R, ReleaseItemsQuery, ReleaseMarkRequest } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { JSON_TYPE, apiError } from '../../http';
import { releaseChecks } from '../../services/releaseChecks';

const text = async (body: string | ReadableStream<Uint8Array>) =>
  typeof body === 'string' ? body : new Response(body).text();

export function releasesRoutes({ deps, mw }: AppContext) {
  const routes = new Hono<AppEnv>();
  const panel = [mw.session, mw.releasesAdmin] as const;

  routes.get(R.release.pattern, ...panel, async (c) => {
    const [summary, indexes, plates, curriculum, task, announcement] = await Promise.all([
      deps.releases.summaryJson(),
      deps.releases.browseIndexesJson(),
      deps.releases.platesJson(),
      deps.releases.curriculumJson(),
      deps.releases.taskJson(),
      deps.releases.announcementJson(),
    ]);
    const summaryText = await text(summary);
    const indexText = await text(indexes);
    const platesText = await text(plates);
    const curriculumText = await text(curriculum);
    const taskText = await text(task);
    return c.body(
      `{"supportedSchemaVersion":${CONTENT_SCHEMA_VERSION},"summary":${summaryText},"browseIndexes":${indexText},"plates":${platesText},"curriculum":${curriculumText},"task":${taskText},"suggestedAnnouncement":${announcement}}`,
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

  routes.get(R.releaseLog.pattern, ...panel, async (c) =>
    c.json((await deps.releases.log()) satisfies ReleaseLog),
  );

  return routes;
}
