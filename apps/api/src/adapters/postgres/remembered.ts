// What the database answered a moment ago, so that not every request asks it again.
/** The answers kept a while per token or session; full, it starts again. */
export function remembered<T>(ttlSeconds: number, max: number, now: () => number) {
  const kept = new Map<string, { value: T; until: number }>();
  return {
    get(token: string): T | undefined {
      const hit = kept.get(token);
      return hit && hit.until > now() ? hit.value : undefined;
    },
    set(token: string, value: T) {
      if (kept.size >= max) kept.clear();
      kept.set(token, { value, until: now() + ttlSeconds * 1000 });
    },
    clear: () => kept.clear(),
  };
}
