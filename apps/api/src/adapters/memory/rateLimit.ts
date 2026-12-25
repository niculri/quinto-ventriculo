// A rate limiter in memory, a fixed window for every key: the machine's, and what the Workers binding does in the tests.
import type { RateLimiter } from '../../ports/rateLimit';

/** `now` in seconds; a refused request does not count, as with the binding. */
export function memoryRateLimiter(
  limit: number,
  periodSeconds: number,
  now: () => number,
): RateLimiter {
  let current = 0;
  const used = new Map<string, number>();
  return {
    allow(key) {
      const window = Math.floor(now() / periodSeconds);
      if (window !== current) used.clear();
      current = window;
      const seen = used.get(key) ?? 0;
      if (seen >= limit) return Promise.resolve(false);
      used.set(key, seen + 1);
      return Promise.resolve(true);
    },
  };
}
