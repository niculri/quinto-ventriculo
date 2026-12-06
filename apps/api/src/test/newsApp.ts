// The app of the tests of the announcements: two courses with material, a release double that publishes and undoes,
// the announcements in memory with the release's state, a clock the test moves and tokens that are their own email.
import type { ContentBundle } from '@qv/schema';
import { memoryAnnouncements } from '../adapters/memory/announcements';
import { memoryRepository } from '../adapters/memory/content';
import { memorySiteSettings } from '../adapters/memory/settings';
import { createApp } from '../app';
import type { ReleaseRepository } from '../ports/releases';
import { MediaSigner } from '../services/mediaSigner';
import { TASK, releases as panelDouble } from './draftApp';

export const NEWS_ADMIN = 'dueno@ug.uchile.cl';
export const NEWS_STUDENT = 'ana@ug.uchile.cl';
/** 2026-11-25 12:00 UTC, in the seconds of `deps.now`. */
const START = Date.parse('2026-11-25T12:00:00Z') / 1000;

const note = (id: string, courseId: string, assessmentId: string) => ({
  id,
  slug: id.toLowerCase(),
  courseId,
  assessmentId,
  kind: 'lecture' as const,
  title: id,
  position: 1,
  updatedAt: '2026-11-20T12:00:00.000Z',
  sources: [],
  html: '<p>x</p>',
  toc: [],
  sections: [],
  hash: id,
  media: [],
});

const NEWS_BUNDLE: ContentBundle = {
  semesters: [{ number: 2, name: '2° Semestre' }],
  courses: [
    { id: 'anatomia-2', semester: 2, name: 'Anatomía II', emoji: '🦴', position: 1 },
    { id: 'fisica', semester: 2, name: 'Física', emoji: '🧲', position: 2 },
  ],
  assessments: [
    { id: 'anatomia-2/certamen-3', courseId: 'anatomia-2', name: 'Certamen 3', position: 3 },
    { id: 'fisica/certamen-1', courseId: 'fisica', name: 'Certamen 1', position: 1 },
  ],
  notes: [
    note('AP-A2-1', 'anatomia-2', 'anatomia-2/certamen-3'),
    note('AP-FI-1', 'fisica', 'fisica/certamen-1'),
  ],
  ankiNoteTypes: [],
  ankiPresets: [],
  ankiDecks: [],
  ankiNotes: [],
  quizzes: [],
};

export function newsApp(
  options: { hiddenCourses?: string[]; announcements?: boolean; versioned?: boolean } = {},
) {
  const clock = { now: START };
  const reads = { catalog: 0, feed: 0 };
  const log = new Map<number, 'published' | 'reverted'>();
  let started = 0;
  let last = 0;
  const releases: ReleaseRepository = {
    ...panelDouble,
    publish: async (input) => {
      started += 1;
      const task = { ...TASK, releaseId: started };
      return { ok: true, result: { id: started, title: input.title, task } };
    },
    publishFinish: async (id) => {
      last = id;
      log.set(id, 'published');
      return {
        ok: true,
        result: { id, title: 'T', publishedAt: '2026-11-25T12:00:00.000Z', changes: {} },
      };
    },
    revert: async (id) => {
      log.set(id, 'reverted');
      return { ok: true, result: { id, revertedAt: '2026-11-25T12:05:00.000Z', changes: {} } };
    },
  };
  const announcements = memoryAnnouncements({
    now: () => clock.now * 1000,
    releaseStatus: (id) => Promise.resolve(log.get(id) ?? null),
  });
  // The tests replace its methods on this same object: counting wraps it in place.
  const feed = announcements.feed.bind(announcements);
  announcements.feed = (at, limit) => {
    reads.feed += 1;
    return feed(at, limit);
  };
  const repository = memoryRepository(NEWS_BUNDLE);
  const app = createApp({
    verifier: { verify: async (token) => ({ id: token, email: token }) },
    repository: {
      ...repository,
      catalog: () => {
        reads.catalog += 1;
        return repository.catalog();
      },
    },
    preview: repository,
    ...(options.versioned
      ? {
          contentVersion: {
            current: async () => `r${String(last)}${log.get(last) === 'reverted' ? 'x' : ''}`,
          },
          contentVersionTtl: 0,
        }
      : {}),
    media: { get: async () => null },
    signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    releases,
    ...(options.announcements === false ? {} : { announcements }),
    settings: memorySiteSettings({ hiddenCourses: options.hiddenCourses ?? [] }),
    settingsTtl: 0,
    admins: { isAdmin: async (token) => token === NEWS_ADMIN },
    now: () => clock.now,
  });
  const call = (path: string, who = NEWS_STUDENT, body?: unknown) =>
    app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      headers: { Authorization: `Bearer ${who}`, 'Content-Type': 'application/json' },
    });
  return { app, call, clock, announcements, reads };
}

type Call = ReturnType<typeof newsApp>['call'];

/** Publishes as the panel does: the start (no atlas rows here) and the finish, which brings the announcement. */
export async function publishThrough(
  call: Call,
  body: { fingerprint: string; title: string; checks: unknown; announcement?: unknown },
) {
  const { announcement, ...start } = body;
  const r = await call('/api/admin/release/publish', NEWS_ADMIN, start);
  if (r.status !== 200) return r;
  const { id } = await r.json<{ id: number }>();
  return call('/api/admin/release/publish/finish', NEWS_ADMIN, { id, announcement });
}
