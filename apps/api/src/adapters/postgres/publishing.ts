// «Publicaciones» in the content database (db/content/aws, schema `publishing`).
import {
  AddedVersion,
  PieceChanges,
  PieceDetail,
  PieceEntries,
  PieceHistory,
  REFUSALS,
  VersionStatus,
  WaitingPieces,
} from '@qv/schema/http';
import type { ContentVersionSource } from '../../ports/contentVersion';
import type { PublicationOutcome, Publishing } from '../../ports/publishing';
import { SERVICE } from './call';
import type { Database } from './call';

function refusalOf(e: unknown): PublicationOutcome | null {
  if (!(e instanceof Error) || (e as { code?: string }).code !== 'P0409') return null;
  const [reason, item = ''] = e.message.split(/: (.*)/s);
  const refused = REFUSALS.find((r) => r === reason);
  return refused ? { refused, item } : null;
}

export function postgresPublishing(db: Database): Publishing {
  const call = async (name: string, args: object) =>
    JSON.parse(await db.call(SERVICE, 'publishing', name, args)) as unknown;
  return {
    async add(piece) {
      const { document } = piece;
      const hash = 'hash' in document ? document.hash : undefined;
      return AddedVersion.parse(await call('add_version', { p: { ...piece, hash } }));
    },
    async publish({ items, reason, news }, by) {
      try {
        const args = { batch: items, by_whom: by, why: reason ?? null, news: news ?? null };
        return { publication: (await call('publish_with_news', args)) as number };
      } catch (e) {
        const refused = refusalOf(e);
        if (refused) return refused;
        throw e;
      }
    },
    async answer(id, version, { key, answer }) {
      const args = { of_item: id, of_version: version, note: key, said: answer };
      try {
        return VersionStatus.parse(await call('answer', args));
      } catch (e) {
        if (refusalOf(e)) return null;
        throw e;
      }
    },
    cardIndex: async (assessment, hash) =>
      (await call('card_index', { assessment, of_hash: hash })) as string | null,
    waiting: async () => WaitingPieces.shape.pieces.parse(await call('waiting', {})),
    history: async (query) => PieceHistory.parse(await call('history', { p: query })),
    piece: async (id) => PieceDetail.nullable().parse(await call('item', { of_item: id })),
    changes: async (id, version, after) =>
      PieceChanges.parse(await call('changes', { of_item: id, of_version: version, after })),
    entries: async (id, q) =>
      PieceEntries.shape.entries.parse(await call('entries', { of_item: id, q })),
    last: async () => (await call('last_publication', {})) as number,
  };
}

/** What the students read also changes with each publication of pieces. */
export const withPublications = (
  source: ContentVersionSource,
  publishing: Publishing,
): ContentVersionSource => ({
  async current() {
    const [version, last] = await Promise.all([source.current(), publishing.last()]);
    return `${version}.p${String(last)}`;
  },
});
