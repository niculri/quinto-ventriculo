// Tests for the panel's catalog: built once for each content version.
import type { Catalog } from '@qv/schema';
import { expect, it } from 'vitest';
import type { Dependencies } from '../../dependencies';
import { publishedCatalog } from '../publishedCatalog';

it('is read again when the version changes or after ten minutes, and every time while the version is not known', async () => {
  let version: string | null = 'r1';
  let t = 1000;
  let reads = 0;
  const repository = { catalog: async () => ({ read: ++reads }) as unknown as Catalog };
  const catalog = publishedCatalog({ repository, now: () => t } as unknown as Dependencies, {
    read: async () => version,
    forget: () => undefined,
  });
  expect([await catalog(), await catalog()]).toEqual([{ read: 1 }, { read: 1 }]);
  version = 'r2';
  expect([await catalog(), await catalog()]).toEqual([{ read: 2 }, { read: 2 }]);
  t += 600;
  expect([await catalog(), await catalog()]).toEqual([{ read: 3 }, { read: 3 }]);
  version = null;
  expect([await catalog(), await catalog()]).toEqual([{ read: 4 }, { read: 5 }]);
});
