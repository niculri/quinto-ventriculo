// Tests for the «Uso» computed on each visit: the three functions' figures in the snapshot's shape, none kept.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type { UsageStatsSource } from '../../ports/usage';
import { liveUsageSnapshots } from '../liveUsageSnapshots';

const NOW_MS = Date.UTC(2026, 11, 16, 12, 0, 0);
const GROUPS = { decks: {}, quizzes: {} };

const stats = (over: Partial<UsageStatsSource> = {}): UsageStatsSource => ({
  stats: async () => ({ figures: 'usage' }),
  atlas: async () => ({ figures: 'atlas' }),
  activity: async () => ({ figures: 'activity' }),
  ...over,
});

let error: MockInstance<typeof console.error>;
beforeEach(() => {
  error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  error.mockRestore();
});

describe('liveUsageSnapshots', () => {
  it('nothing is kept, so it is always read again', async () => {
    expect(await liveUsageSnapshots(stats(), true, () => NOW_MS).read('t')).toBeNull();
  });

  it('refreshing gives the three figures, the hash it was given and the moment', async () => {
    const snapshot = await liveUsageSnapshots(stats(), true, () => NOW_MS).refresh(
      't',
      GROUPS,
      'abc',
    );
    expect(snapshot).toEqual({
      computed_at: '2026-12-16T12:00:00.000Z',
      groups_hash: 'abc',
      usage: { figures: 'usage' },
      atlas: { figures: 'atlas' },
      activity: { figures: 'activity' },
    });
  });

  it('where the atlas and the activity are not configured they are null and not even asked', async () => {
    const atlas = vi.fn(async () => ({}));
    const activity = vi.fn(async () => ({}));
    const snapshot = (await liveUsageSnapshots(
      stats({ atlas, activity }),
      false,
      () => NOW_MS,
    ).refresh('t', GROUPS, 'abc')) as { usage: unknown; atlas: unknown; activity: unknown };
    expect(snapshot).toMatchObject({ usage: { figures: 'usage' }, atlas: null, activity: null });
    expect(atlas).not.toHaveBeenCalled();
    expect(activity).not.toHaveBeenCalled();
  });

  it('an atlas or an activity that cannot be read is null and logged; the usage is not lost', async () => {
    const snapshot = (await liveUsageSnapshots(
      stats({
        atlas: () => Promise.reject(new Error('sin atlas')),
        activity: () => Promise.reject(new Error('sin actividad')),
      }),
      true,
      () => NOW_MS,
    ).refresh('t', GROUPS, 'abc')) as { usage: unknown; atlas: unknown; activity: unknown };
    expect(snapshot).toMatchObject({ usage: { figures: 'usage' }, atlas: null, activity: null });
    expect(error).toHaveBeenCalledTimes(2);
  });
});
