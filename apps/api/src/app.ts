// The HTTP API under /api: session, content reads, signed media, usage counts and the administration routes.
// It does not depend on Cloudflare: it runs the same on the Worker, in Node and in tests.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { API_PREFIX } from '@qv/schema/http';
import { createContext } from './context';
import { resolveDependencies } from './dependencies';
import type { AppOptions } from './dependencies';
import type { AppEnv } from './env';
import { apiError } from './http';
import { limitRequests } from './middleware/rateLimit';
import { recordMaterialAccess } from './middleware/materialAccess';
import { measureTraffic } from './middleware/traffic';
import { accessAuditRoutes } from './routes/admin/accessAudit';
import { awsCostsRoutes } from './routes/admin/awsCosts';
import { announcementsRoutes } from './routes/admin/announcements';
import { cardQualityRoutes } from './routes/admin/cardQuality';
import { publicationsRoutes } from './routes/admin/publications';
import { releaseTasksRoutes } from './routes/admin/releaseTasks';
import { releasesRoutes } from './routes/admin/releases';
import { siteSettingsRoutes } from './routes/admin/siteSettings';
import { unpublishedRoutes } from './routes/admin/unpublished';
import { serversRoutes } from './routes/admin/servers';
import { usageRoutes } from './routes/admin/usage';
import { clientErrorsRoutes } from './routes/admin/clientErrors';
import { ankiRoutes } from './routes/anki';
import { cardIndexRoutes } from './routes/cardIndex';
import { catalogRoutes } from './routes/catalog';
import { curriculumRoutes } from './routes/curriculum';
import { clientErrorRoutes } from './routes/clientError';
import { healthRoutes } from './routes/health';
import { importRoutes } from './routes/import';
import { mediaRoutes } from './routes/media';
import { meRoutes } from './routes/me';
import { newsRoutes } from './routes/news';
import { notesRoutes } from './routes/notes';
import { platesRoutes } from './routes/plates';
import { quizzesRoutes } from './routes/quizzes';
import { signInRoutes } from './routes/signIn';
import { studentDataRoutes } from './routes/studentData';
import { usageOpenRoutes } from './routes/usageOpen';

export function createApp(options: AppOptions) {
  const ctx = createContext(resolveDependencies(options));
  const app = new Hono<AppEnv>().basePath(API_PREFIX);

  app.use('*', measureTraffic(ctx.deps));
  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }));
  app.use('*', limitRequests(ctx.deps));
  app.use('*', recordMaterialAccess(ctx.deps));
  app.use('/admin/*', bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.body(null, 413) }));
  app.onError((err, c) => {
    console.error(err);
    return c.json(apiError('internal', 'Algo salió mal. Intenta de nuevo en un rato.'), 500);
  });
  app.notFound((c) => c.json(apiError('not_found', 'No existe esa ruta.'), 404));

  for (const routes of [
    healthRoutes,
    meRoutes,
    signInRoutes,
    catalogRoutes,
    curriculumRoutes,
    notesRoutes,
    ankiRoutes,
    cardIndexRoutes,
    quizzesRoutes,
    platesRoutes,
    siteSettingsRoutes,
    unpublishedRoutes,
    clientErrorRoutes,
    usageOpenRoutes,
    usageRoutes,
    serversRoutes,
    awsCostsRoutes,
    accessAuditRoutes,
    clientErrorsRoutes,
    cardQualityRoutes,
    releasesRoutes,
    releaseTasksRoutes,
    publicationsRoutes,
    importRoutes,
    announcementsRoutes,
    newsRoutes,
    studentDataRoutes,
    mediaRoutes,
  ]) {
    app.route('/', routes(ctx));
  }

  return app;
}
