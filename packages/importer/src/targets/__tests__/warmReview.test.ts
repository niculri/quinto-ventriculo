// Tests that the draft's review is computed after an import, and that a failure never breaks the import.
import { describe, expect, it } from 'vitest';
import type { ContentDatabase } from '../contentDatabase';
import { warmLine, warmReview } from '../warmReview';

const database = (answer: (reading: unknown) => { message: string } | null) => {
  const asked: unknown[] = [];
  const db: ContentDatabase = {
    rpc: async (fn, args) => {
      asked.push([fn, args.reading]);
      return { data: null, error: answer(args.reading) };
    },
  };
  return { db, asked };
};

describe('warmReview', () => {
  it('asks for the three readings of the page, in order', async () => {
    const { db, asked } = database(() => null);
    expect(await warmReview(db)).toBe(true);
    expect(asked).toEqual([
      ['release_reading', 'summary'],
      ['release_reading', 'plates'],
      ['release_reading', 'inputs'],
    ]);
    expect(warmLine(true)).toContain('listo');
  });

  it('stops and says so when one fails, by its answer or by the network', async () => {
    const { db, asked } = database((r) => (r === 'plates' ? { message: 'timeout' } : null));
    expect(await warmReview(db)).toBe(false);
    expect(asked).toHaveLength(2);
    const offline: ContentDatabase = { rpc: () => Promise.reject(new Error('offline')) };
    expect(await warmReview(offline)).toBe(false);
    expect(warmLine(false)).toContain('se calculará al abrir la página');
  });
});
