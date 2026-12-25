// What the routes share to answer: the error body, the JSON content type and how long an image is kept.
import type { Context } from 'hono';
import type { ApiError } from '@qv/schema';
import type { ErrorCode } from '@qv/schema/http';
import type { AppEnv } from './env';

export const apiError = (code: ErrorCode, message: string): ApiError => ({ error: code, message });

export const JSON_TYPE = { 'Content-Type': 'application/json; charset=UTF-8' };

/** Short, so that an image taken off the site stops showing soon. */
export const MEDIA_MAX_AGE = 600;

/** Work the answer does not wait for; where nothing keeps it going after the answer (the tests), it is done before. */
export function inBackground(c: Context<AppEnv>, work: Promise<void>): Promise<void> {
  try {
    c.executionCtx.waitUntil(work);
    return Promise.resolve();
  } catch {
    return work;
  }
}

/**
 * A file of the store as it goes out. Hono drops the body of a HEAD without cancelling it, and in Node that would keep
 * its connection to the store: some fifty of them, and no image opens any more.
 */
export async function fromStore(method: string, response: Response): Promise<Response> {
  if (method !== 'HEAD') return response;
  await response.body?.cancel();
  return new Response(null, response);
}
