// Tests for whether images are on the site: a key that cannot be one is not asked about, `has` is cheaper than `get`,
// and many keys are found listing their folders, with the same answer as asking each one and few calls.
import { nextTurn } from '@qv/test-setup/wait';
import { describe, expect, it } from 'vitest';
import type { MediaListing, MediaStore } from '../../ports/media';
import { isOnSite, missingOnSite } from '../mediaPresence';

const KEY = `tests/${'a'.repeat(32)}.webp`;

describe('isOnSite', () => {
  it('a key that does not have the shape of one is false without asking the store', async () => {
    let asked = 0;
    const store: MediaStore = {
      get: async () => (asked++, null),
      has: async () => (asked++, true),
    };
    expect(await isOnSite(store, '../secreto')).toBe(false);
    expect(asked).toBe(0);
  });

  it('uses has when the store has it, and reads the object only when it does not', async () => {
    const calls: string[] = [];
    const withHas: MediaStore = {
      get: async () => (calls.push('get'), null),
      has: async () => (calls.push('has'), true),
    };
    expect(await isOnSite(withHas, KEY)).toBe(true);
    const withoutHas: MediaStore = {
      get: async () => (calls.push('get'), { body: new Uint8Array(), contentType: 'x' }),
    };
    expect(await isOnSite(withoutHas, KEY)).toBe(true);
    expect(await isOnSite({ get: async () => null }, KEY)).toBe(false);
    expect(calls).toEqual(['has', 'get']);
  });
});

/** A hex key of the store, as the importer names the images. */
const hex = (n: number) => (n * 2654435761).toString(16).padStart(8, '0').slice(-8);
const card = (n: number) => `cards/${hex(n)}.webp`;

/**
 * A store that lists as R2 does: in order, from `startAfter` or a cursor, up to `limit` entries a page, the keys of a
 * deeper folder folded into one entry; it counts each call and how many are waiting at once.
 */
function fakeStore(keys: string[], limit = 1000, listing = true) {
  const sorted = [...new Set(keys)].sort();
  const there = new Set(sorted);
  const count = { has: 0, list: 0, most: 0 };
  let waiting = 0;
  const call = async <T>(answer: () => T): Promise<T> => {
    waiting += 1;
    count.most = Math.max(count.most, waiting);
    await nextTurn();
    waiting -= 1;
    return answer();
  };
  const has = (key: string) => {
    count.has += 1;
    return call(() => there.has(key));
  };
  if (!listing) return { store: { get: async () => null, has } satisfies MediaStore, count };
  const store: MediaStore = {
    get: async () => null,
    has,
    list: ({ folder, startAfter, cursor }) => {
      count.list += 1;
      return call((): MediaListing => {
        let i = cursor
          ? Number(cursor)
          : sorted.findIndex((k) => k > (startAfter ?? '') && k.startsWith(folder));
        if (i < 0) i = sorted.length;
        const out: string[] = [];
        let entries = 0;
        let lastFolded: string | null = null;
        for (; i < sorted.length && entries < limit; i++) {
          const key = sorted[i]!;
          if (!key.startsWith(folder)) {
            if (key > folder) i = sorted.length;
            break;
          }
          const deeper = key.indexOf('/', folder.length);
          if (deeper >= 0) {
            const sub = key.slice(0, deeper + 1);
            if (sub !== lastFolded) entries += 1;
            lastFolded = sub;
            continue;
          }
          out.push(key);
          entries += 1;
        }
        const more = i < sorted.length && sorted[i]!.startsWith(folder);
        return { keys: out, cursor: more ? String(i) : null };
      });
    },
  };
  return { store, count };
}

describe('missingOnSite', () => {
  it('a few keys are asked one by one, at most six at a time, and come back in the order given', async () => {
    const { store, count } = fakeStore([card(1), card(3), `notes/${hex(5)}.webp`]);
    const asked = [card(3), card(2), '../mal', `notes/${hex(5)}.webp`, card(1), card(2)];
    expect(await missingOnSite(store, asked)).toEqual([card(2), '../mal']);
    expect(count).toMatchObject({ has: 4, list: 0 });
    expect(count.most).toBeLessThanOrEqual(6);
  });

  it('many keys are found listing their folder: the same answer as asking each, in far fewer calls', async () => {
    const stored = Array.from({ length: 12_000 }, (_, i) => card(i));
    const thumbs = Array.from({ length: 3000 }, (_, i) => `cards/thumb/${hex(i)}.webp`);
    const { store, count } = fakeStore([...stored, ...thumbs]);
    const asked = [
      ...Array.from({ length: 2500 }, (_, i) => card(i * 4)),
      ...Array.from({ length: 500 }, (_, i) => card(20_000 + i)),
    ];
    const missing = await missingOnSite(store, asked);
    expect(missing).toEqual(asked.filter((k) => !stored.includes(k)));
    expect(missing).toHaveLength(500);
    // 12,000 keys under «cards/» (and one entry for «cards/thumb/»): 13 pages, plus where the six stretches meet
    expect(count.has).toBe(0);
    expect(count.list).toBeLessThanOrEqual(20);
    expect(count.most).toBeLessThanOrEqual(6);
  });

  it('a key of a deeper folder is listed in its own folder, never taken from the folder above', async () => {
    const thumbs = Array.from({ length: 200 }, (_, i) => `cards/thumb/${hex(i)}.webp`);
    const { store } = fakeStore([...thumbs, ...Array.from({ length: 100 }, (_, i) => card(i))]);
    // «cards/<x>» is not there even though «cards/thumb/<x>» is
    const asked = [...thumbs.slice(0, 60), ...Array.from({ length: 60 }, (_, i) => card(i + 1000))];
    expect(await missingOnSite(store, asked)).toEqual(asked.slice(60));
  });

  it('when a page answers too few of the keys, the rest are asked one by one', async () => {
    const stored = Array.from({ length: 40_000 }, (_, i) => card(i));
    const { store, count } = fakeStore(stored);
    const asked = Array.from({ length: 60 }, (_, i) => card(i * 600 + 7));
    expect(await missingOnSite(store, asked)).toEqual([]);
    expect(count.list).toBeLessThanOrEqual(6);
    expect(count.has).toBeLessThan(60);
  });

  it('pages full of a deeper folder go on to the keys after it', async () => {
    const { store } = fakeStore(
      [
        ...Array.from({ length: 70 }, (_, i) => `cards/${String(i).padStart(3, '0')}.webp`),
        ...Array.from({ length: 50 }, (_, i) => `cards/a${i}/x.webp`),
        'cards/zz.webp',
      ],
      10,
    );
    const asked = [
      ...Array.from({ length: 70 }, (_, i) => `cards/${String(i).padStart(3, '0')}.webp`),
      'cards/zz.webp',
      'cards/zy.webp',
    ];
    expect(await missingOnSite(store, asked)).toEqual(['cards/zy.webp']);
  });

  it('a page with nothing but deeper folders goes on to the next one', async () => {
    const asked = Array.from({ length: 60 }, (_, i) => `cards/k${String(i).padStart(2, '0')}.webp`);
    // «cards/k00.weba/» to «cards/k00.webl/» sort between where the listing starts and the first key
    const deeper = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].map(
      (c) => `cards/k00.web${c}/x.webp`,
    );
    const { store, count } = fakeStore([...asked, ...deeper], 10);
    expect(await missingOnSite(store, asked)).toEqual([]);
    expect(count.has).toBe(0);
  });

  it('a store without listing asks each key', async () => {
    const { store, count } = fakeStore([card(1)], 1000, false);
    const asked = Array.from({ length: 80 }, (_, i) => card(i));
    expect(await missingOnSite(store, asked)).toEqual(asked.slice(0, 1).concat(asked.slice(2)));
    expect(count.has).toBe(80);
  });

  it('a store that fails fails the whole call', async () => {
    const failing: MediaStore = {
      get: async () => null,
      has: async () => true,
      list: async () => {
        throw new Error('R2 caído');
      },
    };
    const asked = Array.from({ length: 60 }, (_, i) => card(i));
    await expect(missingOnSite(failing, asked)).rejects.toThrow('R2 caído');
  });
});
