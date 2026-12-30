// The card browser's index, gzipped: from what is published by pieces, kept for every student, or from the store.
import { PREVIEW_HEADER, PREVIEW_VALUE } from '@qv/schema/http';
import { cardIndexKey } from '@qv/schema';
import type { Dependencies } from '../dependencies';
import { JSON_TYPE, MEDIA_MAX_AGE } from '../http';
import type { MediaObject } from '../ports/media';

/** An index never changes under its hash. */
const KEPT_SECONDS = 3600;

const gzip = (body: ReadableStream<Uint8Array>) =>
  body.pipeThrough(new CompressionStream('gzip') as TransformStream<Uint8Array, Uint8Array>);

/** Null when neither has it. */
export async function findCardIndex(
  { contentCache, publishing, media }: Dependencies,
  assessmentId: string,
  hash: string,
): Promise<MediaObject | null> {
  const contentType = JSON_TYPE['Content-Type'];
  const key = cardIndexKey(assessmentId, hash);
  const kept = await contentCache.match(key);
  if (kept) return { body: kept.gzipped ? kept.body : gzip(kept.body), contentType };
  let json: string | null;
  try {
    json = await publishing.cardIndex(assessmentId, hash);
    if (json !== null) {
      await contentCache.put(key, new Response(json, { headers: JSON_TYPE }), KEPT_SECONDS);
    }
  } catch (error) {
    contentCache.release?.(key);
    throw error;
  }
  if (json === null) {
    contentCache.release?.(key);
    return media.get(key);
  }
  return { body: gzip(new Blob([json]).stream()), contentType };
}

export function cardIndexResponse(
  object: MediaObject,
  options: { preview: boolean; acceptsGzip: boolean; vary: string },
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=UTF-8',
    'Cache-Control': options.preview ? 'no-store' : `private, max-age=${MEDIA_MAX_AGE}`,
    Vary: `${options.vary}, ${PREVIEW_HEADER}, Accept-Encoding`,
    'X-Content-Type-Options': 'nosniff',
  });
  if (options.preview) headers.set(PREVIEW_HEADER, PREVIEW_VALUE);
  if (object.etag) headers.set('ETag', object.etag);
  const body =
    object.body instanceof ReadableStream
      ? object.body
      : new Response(object.body as BodyInit).body;
  if (!body) throw new Error('The index has no body');
  if (options.acceptsGzip) {
    headers.set('Content-Encoding', 'gzip');
    // Without `encodeBody: 'manual'`, Cloudflare would compress the already gzipped body again. (In a constant: only
    // the Worker's types have it.)
    const init = { headers, encodeBody: 'manual' } as const;
    return new Response(body, init);
  }
  return new Response(body.pipeThrough(new DecompressionStream('gzip')), { headers });
}
