// What the files of one worker share: some projects run several test files in the same process, and a clock or a guard
// put twice would go back in time or count double.

const kept = globalThis as unknown as { qvTestSetup?: Map<string, unknown> };

/** What `start` returned the first time it was asked for in this process. */
export function once<T>(name: string, start: () => T): T {
  const all = (kept.qvTestSetup ??= new Map());
  if (!all.has(name)) all.set(name, start());
  return all.get(name) as T;
}
