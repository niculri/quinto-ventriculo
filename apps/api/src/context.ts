// What every route is built from: the dependencies, the middlewares ready to use and the services that keep state.
import type { MiddlewareHandler } from 'hono';
import type { Dependencies } from './dependencies';
import type { AppEnv } from './env';
import { requireAdmin } from './middleware/admin';
import { revalidate } from './middleware/revalidate';
import { requireSession, requireSignIn } from './middleware/session';
import { sharedContent } from './middleware/sharedContent';
import { visibleContent } from './middleware/visibleContent';
import { cardQualityReader } from './services/cardQuality';
import type { CardQualityReader } from './services/cardQuality';
import { contentVersionReader } from './services/contentVersion';
import type { ContentVersionReader } from './services/contentVersion';
import { publishedCatalog } from './services/publishedCatalog';
import type { PublishedCatalog } from './services/publishedCatalog';
import { publishedIds } from './services/publishedIds';
import type { PublishedIds } from './services/publishedIds';
import { siteSettingsReader } from './services/siteSettings';
import type { SiteSettingsReader } from './services/siteSettings';
import { studentNews } from './services/studentNews';
import type { StudentNews } from './services/studentNews';
import { serversReader } from './services/servers';
import type { ServersReader } from './services/servers';
import { usageReader } from './services/usageReader';
import type { UsageReader } from './services/usageReader';

interface Middlewares {
  session: MiddlewareHandler<AppEnv>;
  signedIn: MiddlewareHandler<AppEnv>;
  visibleContent: MiddlewareHandler<AppEnv>;
  /** After `visibleContent`: a 304 when nothing the students get changed. */
  revalidate: MiddlewareHandler<AppEnv>;
  /** The same for what does not depend on the courses turned off (the card changes). */
  revalidatePublished: MiddlewareHandler<AppEnv>;
  /** After either: the same answer for every student, from the cache shared by all of them. */
  shared: MiddlewareHandler<AppEnv>;
  releasesAdmin: MiddlewareHandler<AppEnv>;
  publishingAdmin: MiddlewareHandler<AppEnv>;
  announcementsAdmin: MiddlewareHandler<AppEnv>;
  settingsAdmin: MiddlewareHandler<AppEnv>;
  unpublishedAdmin: MiddlewareHandler<AppEnv>;
  usageAdmin: MiddlewareHandler<AppEnv>;
  serversAdmin: MiddlewareHandler<AppEnv>;
  errorsAdmin: MiddlewareHandler<AppEnv>;
  accessAuditAdmin: MiddlewareHandler<AppEnv>;
  awsCostsAdmin: MiddlewareHandler<AppEnv>;
  cardQualityAdmin: MiddlewareHandler<AppEnv>;
}

interface Services {
  settings: SiteSettingsReader;
  contentVersion: ContentVersionReader;
  publishedCatalog: PublishedCatalog;
  publishedIds: PublishedIds;
  usage: UsageReader;
  servers: ServersReader;
  cardQuality: CardQualityReader;
  news: StudentNews;
}

export interface AppContext {
  deps: Dependencies;
  mw: Middlewares;
  services: Services;
}

export function createContext(deps: Dependencies): AppContext {
  const settings = siteSettingsReader(deps);
  const contentVersion = contentVersionReader(deps);
  const catalog = publishedCatalog(deps, contentVersion);
  const { configured } = deps;
  return {
    deps,
    mw: {
      session: requireSession(deps),
      signedIn: requireSignIn(deps),
      visibleContent: visibleContent(settings),
      revalidate: revalidate(deps, contentVersion, true),
      revalidatePublished: revalidate(deps, contentVersion, false),
      shared: sharedContent(deps),
      releasesAdmin: requireAdmin(deps, configured.releases),
      publishingAdmin: requireAdmin(deps, configured.publishing),
      announcementsAdmin: requireAdmin(deps, configured.announcements),
      settingsAdmin: requireAdmin(deps, configured.settings),
      unpublishedAdmin: requireAdmin(deps, configured.unpublished),
      usageAdmin: requireAdmin(deps, configured.usageStats),
      serversAdmin: requireAdmin(deps, configured.serverMetrics),
      errorsAdmin: requireAdmin(deps, configured.clientErrorsReader),
      accessAuditAdmin: requireAdmin(deps, configured.accessAuditReader),
      awsCostsAdmin: requireAdmin(deps, configured.awsCostsReader),
      cardQualityAdmin: requireAdmin(deps, configured.cardQuality),
    },
    services: {
      settings,
      contentVersion,
      publishedCatalog: catalog,
      publishedIds: publishedIds(deps),
      usage: usageReader(deps, catalog),
      servers: serversReader(deps),
      cardQuality: cardQualityReader(deps, catalog),
      news: studentNews(deps),
    },
  };
}
