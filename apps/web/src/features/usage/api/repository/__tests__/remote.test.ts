// Tests the usage events through the API: record_activity() with `keepalive` when asked, nothing without a session,
// and a refusal as an error.
import type { ActivityEvent } from '@qv/schema/user';
import { describe, expect, it } from 'vitest';
import { answeredClient } from '../../../../../test/studentData';
import { remoteActivityRepository } from '../remote';

const EVENT: ActivityEvent = {
  kind: 'atlas_search',
  at: '2026-12-12T15:00:00.000Z',
  device: 'tablet',
  books: ['atlas'],
  results: 3,
};

describe('remoteActivityRepository', () => {
  it.each([true, false])('posts the batch to record_activity, keepalive %s', async (keepalive) => {
    const { client, requests } = answeredClient(() => ({ body: 1 }));
    expect(await remoteActivityRepository(client).record([EVENT], { keepalive })).toBe(1);
    expect(requests.map((r) => [r.name, r.args, r.keepalive])).toEqual([
      ['record_activity', { p: { events: [EVENT] } }, keepalive],
    ]);
  });

  it('without a session it sends nothing', async () => {
    const { client, requests } = answeredClient(undefined, false);
    expect(await remoteActivityRepository(client).record([EVENT], { keepalive: false })).toBe(0);
    expect(requests).toEqual([]);
  });

  it('a refusal is an error with its status', async () => {
    const { client } = answeredClient(() => ({ status: 404 }));
    await expect(
      remoteActivityRepository(client).record([EVENT], { keepalive: false }),
    ).rejects.toThrow('record_activity: 404');
  });
});
