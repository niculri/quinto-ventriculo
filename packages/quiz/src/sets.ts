// Questions that go together («responda las próximas dos preguntas»): a set enters, leaves and moves in a round
// whole, its questions in their order.

/** A question as far as its set goes. */
interface SetMember {
  id: string;
  set?: string | undefined;
}

/** The items in runs: the consecutive questions of one set together, every other item alone. */
export function runsOf<T>(items: readonly T[], setOf: (item: T) => string | undefined): T[][] {
  const runs: T[][] = [];
  for (const item of items) {
    const set = setOf(item);
    const last = runs.at(-1);
    if (set !== undefined && last && setOf(last[0]!) === set) last.push(item);
    else runs.push([item]);
  }
  return runs;
}

/** The ids with the rest of each one's set: a set at the place of its first id, its questions in the order of `all`. */
export function withSets(ids: readonly string[], all: readonly SetMember[]): string[] {
  const setOf = new Map(all.map((q) => [q.id, q.set]));
  const members = new Map<string, string[]>();
  for (const q of all) {
    if (q.set !== undefined) members.set(q.set, [...(members.get(q.set) ?? []), q.id]);
  }
  const out: string[] = [];
  const taken = new Set<string>();
  for (const id of ids) {
    const set = setOf.get(id);
    for (const x of set === undefined ? [id] : members.get(set)!) {
      if (taken.has(x)) continue;
      taken.add(x);
      out.push(x);
    }
  }
  return out;
}

/** Whether the question at `index` of a queue opens its run, and how long the run is from there. */
export function runAt(
  queue: readonly string[],
  index: number,
  setOf: (id: string) => string | undefined,
): { opens: boolean; length: number } {
  const set = setOf(queue[index]!);
  if (set === undefined) return { opens: true, length: 1 };
  let length = 1;
  while (index + length < queue.length && setOf(queue[index + length]!) === set) length++;
  return { opens: index === 0 || setOf(queue[index - 1]!) !== set, length };
}
