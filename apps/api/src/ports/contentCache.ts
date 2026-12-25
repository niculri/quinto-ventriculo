// A cache of the material's answers shared by every student: only what is the same for all of them goes in.

/** An answer as it went out: its body (passed on unread) and its type. */
export interface CachedAnswer {
  body: ReadableStream<Uint8Array>;
  contentType: string;
  /** The body is gzipped: it goes out as it is to a browser that takes it. */
  gzipped?: boolean;
}

export interface ContentCache {
  /** Null when there is nothing under `key`, or the cache failed: the answer is then read again. */
  match(key: string): Promise<CachedAnswer | null>;
  /** After a `match` without an answer that no `put` follows: whoever waits for this key goes on alone. */
  release?(key: string): void;
  put(key: string, answer: Response, ttlSeconds: number): Promise<void>;
}

/** Without one, every answer is read from the content database, as before the cache. */
export const NO_CONTENT_CACHE: ContentCache = {
  match: () => Promise.resolve(null),
  put: () => Promise.resolve(),
};
