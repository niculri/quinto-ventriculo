// «Atlas anatomía» on Supabase: the search and a plate pass through without parsing (the Worker only signs their
// images); the books are a short list.
import { CONTENT_RPC } from '@qv/schema/content';
import type { PlateRepository } from '../../ports/plates';
import { contentClient } from './client';
import type { ContentClient } from './client';
import { fromDatabase } from './json';
import { rawRpcOf } from './rawRpc';
import type { RawRpc } from './rawRpc';
import { nonNull } from './stream';
import { unwrap } from './unwrap';

export function supabasePlates(
  url: string,
  serviceKey: string,
  schema: 'public' | 'draft' = 'public',
  client: ContentClient = contentClient(url, serviceKey),
  rawRpc: RawRpc<'public' | 'draft'> = rawRpcOf(url, serviceKey, schema),
): PlateRepository {
  const db = client.schema(schema);
  return {
    async books() {
      const rows = unwrap(await db.rpc('plate_books'), 'plate books');
      return fromDatabase('plate_books', CONTENT_RPC.plate_books.returns, rows);
    },
    searchJson: (p) =>
      rawRpc('search_plates', {
        query: p.query,
        books: p.books.length ? [...p.books] : null,
        subject: p.subject,
        after: p.after,
        max_results: p.limit,
        literal: p.literal,
      }),
    plateJson: async (id) => nonNull(await rawRpc('plate_detail', { plate_id: id })),
    // (in public also for the draft: the task that hides the atlas is one)
    async updating() {
      const status = unwrap(await client.schema('public').rpc('plates_status'), 'plates status');
      return fromDatabase('plates_status', CONTENT_RPC.plates_status.returns, status).updating;
    },
  };
}
