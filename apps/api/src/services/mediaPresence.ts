// Whether images are in the media store: one key with `has` (or a `get`), many at once by listing their folders.
import type { MediaStore } from '../ports/media';
import { isValidKey } from './mediaSigner';

/** A Worker keeps at most six connections waiting for an answer: the runtime queues the rest. */
const CONCURRENCY = 6;
/** A folder with more keys than this to look for is listed (up to 1,000 keys a call) instead of asked key by key. */
const LIST_FROM = 50;
/** A listed page that answers fewer of the keys than one round of lookups is not worth it: the rest go key by key. */
const WORTH_A_PAGE = CONCURRENCY;

type List = NonNullable<MediaStore['list']>;

export async function isOnSite(media: MediaStore, key: string): Promise<boolean> {
  if (!isValidKey(key)) return false;
  if (media.has) return media.has(key);
  return (await media.get(key)) !== null;
}

/**
 * The keys the store does not have, in the order given. A key counts as there only when the store answered it (a
 * lookup or a listed page): an error fails the whole call, never a guess.
 */
export async function missingOnSite(media: MediaStore, keys: readonly string[]): Promise<string[]> {
  const unique = [...new Set(keys)];
  const found = new Set<string>();
  const lookUp = (key: string) => async () => {
    if (await isOnSite(media, key)) found.add(key);
  };
  const leftover: string[] = [];
  const first: (() => Promise<void>)[] = [];
  for (const [folder, inFolder] of byFolder(unique.filter(isValidKey))) {
    if (!media.list || inFolder.length <= LIST_FROM) {
      first.push(...inFolder.map(lookUp));
      continue;
    }
    const list = media.list.bind(media);
    for (const run of runsOf(inFolder)) {
      first.push(async () => {
        leftover.push(...(await listRun(list, folder, run, found)));
      });
    }
  }
  await inPool(first);
  await inPool(leftover.map(lookUp));
  return unique.filter((k) => !found.has(k));
}

/** The keys of each folder («cards/», «cards/thumb/»), sorted as the store lists them (keys are ASCII). */
function byFolder(keys: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const key of keys) {
    const folder = key.slice(0, key.lastIndexOf('/') + 1);
    const inFolder = out.get(folder);
    if (inFolder) inFolder.push(key);
    else out.set(folder, [key]);
  }
  for (const list of out.values()) list.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return out;
}

/** Up to CONCURRENCY stretches of consecutive keys, listed side by side. */
function runsOf(sorted: string[]): string[][] {
  const runs = Math.min(CONCURRENCY, Math.ceil(sorted.length / LIST_FROM));
  const size = Math.ceil(sorted.length / runs);
  return Array.from({ length: runs }, (_, i) => sorted.slice(i * size, (i + 1) * size)).filter(
    (r) => r.length > 0,
  );
}

/**
 * Lists the folder from just before the run's first key to its last, marking what it finds; gives back the keys left
 * when the pages stop paying (the store is much bigger than what is looked for).
 */
async function listRun(
  list: List,
  folder: string,
  run: string[],
  found: Set<string>,
): Promise<string[]> {
  const wanted = new Set(run);
  let rest = run;
  // (a prefix of a key sorts before it, and the folder's own keys are longer than the folder)
  let page = await list({ folder, startAfter: run[0]!.slice(0, -1) });
  for (;;) {
    const last = page.keys.at(-1);
    for (const key of page.keys) if (wanted.has(key)) found.add(key);
    const answered = last === undefined ? 0 : rest.filter((k) => k <= last).length;
    rest = last === undefined ? rest : rest.filter((k) => k > last);
    if (rest.length === 0 || page.cursor === null) return [];
    if (last !== undefined && answered < WORTH_A_PAGE) return rest;
    page = await list({ folder, cursor: page.cursor });
  }
}

async function inPool(tasks: (() => Promise<void>)[]): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) await tasks[next++]!();
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, worker));
}
