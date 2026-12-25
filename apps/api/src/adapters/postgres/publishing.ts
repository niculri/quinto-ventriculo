// «Publicaciones» in the content database (db/content/aws, schema `publishing`).
import { AddedVersion, REFUSALS } from '@qv/schema/http';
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
    async publish({ items, reason }, by) {
      try {
        const args = { batch: items, by_whom: by, why: reason ?? null };
        return { publication: (await call('publish', args)) as number };
      } catch (e) {
        const refused = refusalOf(e);
        if (refused) return refused;
        throw e;
      }
    },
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
