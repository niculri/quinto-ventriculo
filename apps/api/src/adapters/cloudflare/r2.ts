// The media store on Cloudflare R2.
import type { MediaStore } from '../../ports/media';

export function r2Store(bucket: R2Bucket): MediaStore {
  return {
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return {
        body: obj.body,
        contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
        etag: obj.httpEtag,
      };
    },
    async has(key) {
      return (await bucket.head(key)) !== null;
    },
    async list({ folder, startAfter, cursor }) {
      const page = await bucket.list({
        prefix: folder,
        delimiter: '/',
        limit: 1000,
        ...(cursor ? { cursor } : startAfter ? { startAfter } : {}),
      });
      return {
        keys: page.objects.map((o) => o.key),
        cursor: page.truncated ? page.cursor : null,
      };
    },
  };
}
