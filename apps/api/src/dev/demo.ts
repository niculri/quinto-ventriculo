// The API for local development only (`npm run dev:demo`), with the importer's dry-run content and a fake session.
// The production Worker does not import this file.
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AnnouncementRow, ContentBundle } from '@qv/schema';
import { Curriculum } from '@qv/schema/curriculum';
import { memoryAnnouncements } from '../adapters/memory/announcements';
import { demoCardQuality } from '../adapters/memory/cardQuality';
import { memoryClientErrors } from '../adapters/memory/clientErrors';
import { memoryContentCache } from '../adapters/memory/contentCache';
import { memoryRepository } from '../adapters/memory/content';
import { publishingSite } from '../adapters/memory/publishing';
import { folderReleaseRepository } from '../adapters/memory/releases';
import { memorySiteSettings } from '../adapters/memory/settings';
import { folderUnpublishedRepository } from '../adapters/memory/unpublished';
import { demoServers, demoTraffic } from '../adapters/memory/servers';
import { demoDailyFigures, demoUsageEvents, demoUsageStats } from '../adapters/memory/usage';
import { supabaseVerifier } from '../adapters/supabase/session';
import { supabaseStudentData } from '../adapters/supabase/studentData';
import { createApp } from '../app';
import type { MediaStore } from '../ports/media';
import type { SessionVerifier } from '../ports/session';
import { deepHealth } from '../services/health';
import { MediaSigner, isValidKey } from '../services/mediaSigner';
import { demoClientErrors } from './demoErrors';
import { demoPlates } from './demoPlates';

export const DEMO_TOKEN = 'demo-local';
/** What signs the demo's images. */
export const DEMO_MEDIA_SECRET = 'secreto-solo-para-desarrollo-local-0123456789';
export const DEMO_USER = {
  id: '00000000-0000-4000-8000-0000000000de',
  email: 'demo@ug.uchile.cl',
};

export interface DemoOptions {
  /** For `npm run dev:local`: a real Supabase session, and its student's data, with the folder's content. */
  supabase?: { url: string; publishableKey: string };
}

/** The images of the importer's folder, `<folder>/media/<key>`. */
export function folderMedia(outputFolder: string): MediaStore {
  return {
    async get(key) {
      if (!isValidKey(key)) return null;
      try {
        return {
          body: await readFile(join(outputFolder, 'media', key)),
          contentType: 'image/webp',
        };
      } catch {
        return null;
      }
    },
    async has(key) {
      if (!isValidKey(key)) return false;
      return access(join(outputFolder, 'media', key)).then(
        () => true,
        () => false,
      );
    },
  };
}

/**
 * The images of the folder and, first, those of the private export of «Atlas anatomía». Without `has`, whether an image
 * is there is a `get` of both.
 */
function withPlates(folder: MediaStore, plates: MediaStore | null): MediaStore {
  if (!plates) return folder;
  return { get: async (key) => (await plates.get(key)) ?? folder.get(key) };
}

/** `<folder>/announcements.json`, the demo's announcements already out (none if there is no file). */
async function demoAnnouncements(outputFolder: string): Promise<AnnouncementRow[]> {
  const text = await readFile(join(outputFolder, 'announcements.json'), 'utf8').catch(() => '[]');
  return AnnouncementRow.array().parse(JSON.parse(text));
}

/** The importer's `curriculum.json` of a folder, or null without one. */
async function readCurriculum(folder: string): Promise<Curriculum | null> {
  const text = await readFile(join(folder, 'curriculum.json'), 'utf8').catch(() => null);
  return text === null ? null : Curriculum.parse(JSON.parse(text));
}

export async function createDemoApp(outputFolder: string, options: DemoOptions = {}) {
  const readBundle = async (path: string) =>
    ContentBundle.parse(JSON.parse(await readFile(path, 'utf8')));
  const bundle = await readBundle(join(outputFolder, 'content.json'));
  const draft = await readBundle(join(outputFolder, 'draft', 'content.json')).catch(() => bundle);
  const verifier: SessionVerifier = options.supabase
    ? supabaseVerifier({ supabaseUrl: options.supabase.url })
    : { verify: (token) => Promise.resolve(token === DEMO_TOKEN ? DEMO_USER : null) };
  const plates = await demoPlates(outputFolder);
  const media = withPlates(folderMedia(outputFolder), plates?.media ?? null);
  const usageEvents = demoUsageEvents(bundle);
  const clientErrors = memoryClientErrors({ start: demoClientErrors(Date.now()) });
  const curriculum = await readCurriculum(outputFolder);
  const draftCurriculum = (await readCurriculum(join(outputFolder, 'draft'))) ?? curriculum;
  const preview = memoryRepository(draft, draftCurriculum);
  const { repository, releases, contentVersion } = publishingSite({
    published: memoryRepository(bundle, curriculum),
    draft: preview,
    releases: await folderReleaseRepository(outputFolder),
  });
  const announcements = memoryAnnouncements({
    start: await demoAnnouncements(outputFolder),
    releaseStatus: async (id) =>
      (await releases.log()).releases.find((r) => r.id === id)?.status ?? null,
  });
  return createApp({
    verifier,
    ...(options.supabase
      ? {
          studentData: supabaseStudentData({
            supabaseUrl: options.supabase.url,
            publishableKey: options.supabase.publishableKey,
          }),
        }
      : {}),
    repository,
    announcements,
    media,
    signer: new MediaSigner(DEMO_MEDIA_SECRET),
    preview,
    releases,
    contentVersion,
    ...(plates ? { plates: plates.repository } : {}),
    // As in the Worker, so that the e2e tests go through the shared cache too.
    contentCache: memoryContentCache(() => Math.floor(Date.now() / 1000)),
    settings: memorySiteSettings(),
    unpublished: await folderUnpublishedRepository(outputFolder),
    admins: {
      isAdmin: (token) => Promise.resolve(!options.supabase && token === DEMO_TOKEN),
    },
    usageStats: demoUsageStats(Date.now, [
      ...new Set(bundle.ankiDecks.flatMap((d) => (d.courseId ? [d.courseId] : []))),
    ]),
    cardQuality: demoCardQuality(bundle),
    usageOpens: usageEvents,
    usageEvents,
    dailyFigures: demoDailyFigures(),
    serverMetrics: demoServers(),
    trafficReader: demoTraffic(),
    clientErrors,
    clientErrorsReader: clientErrors,
    deepHealth: deepHealth({
      content: async () => {
        await repository.catalog();
      },
      media: async () => {
        await access(join(outputFolder, 'media'));
      },
    }),
  });
}
