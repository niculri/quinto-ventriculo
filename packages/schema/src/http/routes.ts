// The API's routes: the method and pattern the Worker serves (Hono's syntax, under API_PREFIX) and the path the web
// asks for. A contract test in the web checks that both sides use exactly these.
import type { ReleaseItemKind } from '../release/release';
import type { PieceHistoryQuery } from './pieces';
import { PUBLISHED_SOURCE } from './requests';
import type { ServerRange } from './servers';
import { plateSearchParams } from './plateSearch';
import type { PlateSearch } from './plateSearch';

export const API_PREFIX = '/api';

type Method = 'GET' | 'PUT' | 'POST';
const route = <M extends Method, P extends string>(method: M, pattern: P) => ({ method, pattern });

export const API_ROUTES = {
  health: route('GET', '/health'),
  deepHealth: route('GET', '/health/deep'),
  me: route('GET', '/me'),
  session: route('GET', '/auth/session'),
  googleToken: route('POST', '/auth/google/token'),
  googleRedirect: route('GET', '/auth/google'),
  googleReturn: route('POST', '/auth/google/return'),
  signOut: route('POST', '/auth/sign-out'),
  catalog: route('GET', '/catalog'),
  curriculum: route('GET', '/curriculum'),
  note: route('GET', '/notes/:slug'),
  search: route('GET', '/search'),
  deck: route('GET', '/decks/:id'),
  cardIndex: route('GET', '/anki/index/:course/:assessment/:hash'),
  thumbs: route('GET', '/anki/thumbs'),
  cardChanges: route('GET', '/anki/card-changes'),
  card: route('GET', '/cards/:noteGuid/:ord'),
  quizzes: route('GET', '/quizzes'),
  quiz: route('GET', '/quizzes/:id'),
  quizSection: route('GET', '/quizzes/:id/sections/:sectionId'),
  plateBooks: route('GET', '/plates/books'),
  plateSearch: route('GET', '/plates/search'),
  plate: route('GET', '/plates/:id{[a-z0-9]+:[a-z0-9-]+}'),
  siteSettings: route('GET', '/admin/site-settings'),
  setSiteSettings: route('PUT', '/admin/site-settings'),
  unpublished: route('GET', '/admin/unpublished'),
  usageOpen: route('POST', '/usage/open'),
  clientError: route('POST', '/client-error'),
  usage: route('GET', '/admin/usage'),
  usageRefresh: route('POST', '/admin/usage/refresh'),
  servers: route('GET', '/admin/servers'),
  awsCosts: route('GET', '/admin/aws-costs'),
  accessAudit: route('GET', '/admin/access-audit'),
  clientErrors: route('GET', '/admin/errors'),
  cardQuality: route('GET', '/admin/card-quality'),
  release: route('GET', '/admin/release'),
  releaseItems: route('GET', '/admin/release/items'),
  releaseChecks: route('GET', '/admin/release/checks'),
  releaseMarks: route('PUT', '/admin/release/marks'),
  publishRelease: route('POST', '/admin/release/publish'),
  publishStep: route('POST', '/admin/release/publish/step'),
  publishFinish: route('POST', '/admin/release/publish/finish'),
  publishDiscard: route('POST', '/admin/release/publish/discard'),
  revertRelease: route('POST', '/admin/release/revert'),
  revertStep: route('POST', '/admin/release/revert/step'),
  revertFinish: route('POST', '/admin/release/revert/finish'),
  revertDiscard: route('POST', '/admin/release/revert/discard'),
  releaseLog: route('GET', '/admin/releases'),
  news: route('GET', '/news'),
  announcements: route('GET', '/admin/announcements'),
  saveAnnouncement: route('POST', '/admin/announcements'),
  withdrawAnnouncement: route('POST', '/admin/announcements/withdraw'),
  addVersion: route('POST', '/import/items/:id/versions'),
  importPlates: route('POST', '/import/plates'),
  publish: route('POST', '/admin/publications'),
  pieceHistory: route('GET', '/admin/publications'),
  waitingPieces: route('GET', '/admin/items'),
  piece: route('GET', '/admin/items/:id'),
  pieceEntries: route('GET', '/admin/items/:id/entries'),
  pieceChanges: route('GET', '/admin/items/:id/versions/:version/changes'),
  answerPiece: route('POST', '/admin/items/:id/versions/:version/answers'),
  studentData: route('POST', '/rpc/:name{[a-z_]+}'),
  media: route('GET', '/media/:key{.+}'),
} as const;

export type ApiRouteName = keyof typeof API_ROUTES;

/** Puts each value in its `:name` in one pass, as it comes: the caller encodes what needs it. */
function fill(pattern: string, values: Record<string, string | number> = {}): string {
  return (
    API_PREFIX + pattern.replace(/:(\w+)(?:\{[^}]*\})?/g, (_, name: string) => String(values[name]))
  );
}

const R = API_ROUTES;
/** The admin mode's way to ask for what the students have (see `PublishedSource`). */
const asPublished = (path: string, published: boolean) =>
  published ? `${path}?source=${PUBLISHED_SOURCE}` : path;

/** The path of each route, with its query. Anki's guids may have «/», «%» or «?»: they travel encoded. */
export const apiPaths = {
  session: () => fill(R.session.pattern),
  googleToken: () => fill(R.googleToken.pattern),
  googleRedirect: (next: string) =>
    `${fill(R.googleRedirect.pattern)}?${new URLSearchParams({ next }).toString()}`,
  googleReturn: () => fill(R.googleReturn.pattern),
  signOut: () => fill(R.signOut.pattern),
  catalog: (published = false) => asPublished(fill(R.catalog.pattern), published),
  curriculum: (published = false) => asPublished(fill(R.curriculum.pattern), published),
  note: (slug: string) => fill(R.note.pattern, { slug: encodeURIComponent(slug) }),
  search: (query: string, limit: number) =>
    `${fill(R.search.pattern)}?${new URLSearchParams({ q: query, limit: String(limit) }).toString()}`,
  deck: (id: string, published = false) =>
    asPublished(fill(R.deck.pattern, { id: encodeURIComponent(id) }), published),
  /** The assessment's id is `course/assessment`: it fills two segments, as it is. */
  cardIndex: (assessmentId: string, hash: string) =>
    fill(R.cardIndex.pattern.replace(':course/:assessment', ':assessmentId'), {
      assessmentId,
      hash,
    }),
  thumbs: () => fill(R.thumbs.pattern),
  cardChanges: (since: number) => `${fill(R.cardChanges.pattern)}?since=${since}`,
  card: (noteGuid: string, ord: number, published = false) =>
    asPublished(fill(R.card.pattern, { noteGuid: encodeURIComponent(noteGuid), ord }), published),
  quizzes: (filter: { course?: string; assessment?: string }) =>
    `${fill(R.quizzes.pattern)}${Object.keys(filter).length ? `?${new URLSearchParams(filter).toString()}` : ''}`,
  quiz: (id: string, published = false) =>
    asPublished(fill(R.quiz.pattern, { id: encodeURIComponent(id) }), published),
  quizSection: (id: string, sectionId: string, published = false) =>
    asPublished(
      fill(R.quizSection.pattern, {
        id: encodeURIComponent(id),
        sectionId: encodeURIComponent(sectionId),
      }),
      published,
    ),
  plateBooks: () => fill(R.plateBooks.pattern),
  plateSearch: (query: PlateSearch) =>
    `${fill(R.plateSearch.pattern)}?${new URLSearchParams(plateSearchParams(query)).toString()}`,
  /** A plate's id is only lowercase letters, digits, «-» and one «:»: it travels as it is. */
  plate: (id: string) => fill(R.plate.pattern, { id }),
  siteSettings: () => fill(R.siteSettings.pattern),
  unpublished: () => fill(R.unpublished.pattern),
  usageOpen: () => fill(R.usageOpen.pattern),
  clientError: () => fill(R.clientError.pattern),
  usage: () => fill(R.usage.pattern),
  usageRefresh: () => fill(R.usageRefresh.pattern),
  servers: (range: ServerRange) =>
    `${fill(R.servers.pattern)}?${new URLSearchParams({ range }).toString()}`,
  awsCosts: () => fill(R.awsCosts.pattern),
  accessAudit: () => fill(R.accessAudit.pattern),
  clientErrors: (days: number) =>
    `${fill(R.clientErrors.pattern)}?${new URLSearchParams({ days: String(days) }).toString()}`,
  cardQuality: (deckId: string) =>
    `${fill(R.cardQuality.pattern)}?${new URLSearchParams({ deck: deckId }).toString()}`,
  release: () => fill(R.release.pattern),
  releaseItems: (assessment: string, kind: ReleaseItemKind, afterKey: string | null) =>
    `${fill(R.releaseItems.pattern)}?${new URLSearchParams({ assessment, kind, ...(afterKey ? { after: afterKey } : {}) }).toString()}`,
  releaseChecks: () => fill(R.releaseChecks.pattern),
  releaseMarks: () => fill(R.releaseMarks.pattern),
  publishRelease: () => fill(R.publishRelease.pattern),
  publishStep: () => fill(R.publishStep.pattern),
  publishFinish: () => fill(R.publishFinish.pattern),
  publishDiscard: () => fill(R.publishDiscard.pattern),
  revertRelease: () => fill(R.revertRelease.pattern),
  revertStep: () => fill(R.revertStep.pattern),
  revertFinish: () => fill(R.revertFinish.pattern),
  revertDiscard: () => fill(R.revertDiscard.pattern),
  releaseLog: () => fill(R.releaseLog.pattern),
  news: () => fill(R.news.pattern),
  announcements: () => fill(R.announcements.pattern),
  withdrawAnnouncement: () => fill(R.withdrawAnnouncement.pattern),
  addVersion: (item: string) => fill(R.addVersion.pattern, { id: encodeURIComponent(item) }),
  importPlates: () => fill(R.importPlates.pattern),
  publish: () => fill(R.publish.pattern),
  pieceHistory: (query: PieceHistoryQuery) => {
    const asked = Object.entries(query).filter(([, value]) => value) as [string, string][];
    const params = new URLSearchParams(asked).toString();
    return fill(R.pieceHistory.pattern) + (params && `?${params}`);
  },
  waitingPieces: () => fill(R.waitingPieces.pattern),
  piece: (id: string) => fill(R.piece.pattern, { id: encodeURIComponent(id) }),
  pieceEntries: (id: string, q: string) =>
    `${fill(R.pieceEntries.pattern, { id: encodeURIComponent(id) })}?${new URLSearchParams({ q }).toString()}`,
  pieceChanges: (id: string, version: number, after: number | null) =>
    fill(R.pieceChanges.pattern, { id: encodeURIComponent(id), version }) +
    (after === null ? '' : `?after=${String(after)}`),
  answerPiece: (id: string, version: number) =>
    fill(R.answerPiece.pattern, { id: encodeURIComponent(id), version }),
  studentData: (name: string) => fill(R.studentData.pattern, { name }),
  /** Without the signature: the Worker adds `?e=…&s=…`, or the browser's thumbnail signature. */
  media: (key: string) => fill(R.media.pattern, { key }),
};
