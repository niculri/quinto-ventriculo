// Tests the usage events kept in the browser for the demo: the last 500, in its storage or in memory if it is blocked.
import { describe, expect, it } from 'vitest';
import type { ActivityEvent } from '@qv/schema/user';
import { storageKeys } from '../../../../../shared/lib/storage';
import { localActivityRepository } from '../memory';

const at = '2026-12-12T15:00:00.000Z';
const view = (path: string): ActivityEvent => ({ kind: 'page_view', at, device: 'computer', path });

describe('localActivityRepository', () => {
  it('keeps the events in its storage and says how many it kept', async () => {
    window.localStorage.clear();
    const repo = localActivityRepository({ storage: window.localStorage });
    expect(await repo.record([view('/a'), view('/b')], { keepalive: false })).toBe(2);
    expect(localActivityRepository({ storage: window.localStorage }).events()).toEqual([
      view('/a'),
      view('/b'),
    ]);
    expect(JSON.parse(window.localStorage.getItem(storageKeys.demo.activity) ?? '[]')).toHaveLength(
      2,
    );
  });

  it('only the last 500', async () => {
    const repo = localActivityRepository();
    await repo.record(
      Array.from({ length: 510 }, (_, i) => view(`/${String(i)}`)),
      {
        keepalive: true,
      },
    );
    expect(repo.events()).toHaveLength(500);
    expect(repo.events()[0]).toEqual(view('/10'));
  });

  it('with a blocked storage, in memory', async () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    const repo = localActivityRepository({ storage: blocked });
    await repo.record([view('/a')], { keepalive: false });
    expect(repo.events()).toEqual([view('/a')]);
  });
});
