// Tests what was read of the announcements through the API: the row as ISO, none yet, and the failures.
import { describe, expect, it } from 'vitest';
import { answeredClient, refusal } from '../../../../../test/studentData';
import { remoteNewsRepository } from '../remote';

const UNTIL = '2026-11-25T12:00:00.000Z';

describe('remoteNewsRepository', () => {
  it('reads the row and moves it forward, as ISO', async () => {
    const { client, requests } = answeredClient((r) => ({
      body:
        r.name === 'read_news_seen'
          ? [{ seen_until: '2026-11-20T12:00:00+00:00' }]
          : '2026-11-25T12:00:00+00:00',
    }));
    const repo = remoteNewsRepository(client);
    expect(await repo.seenUntil()).toBe('2026-11-20T12:00:00.000Z');
    expect(await repo.markSeen(UNTIL)).toBe(UNTIL);
    expect(requests.map((r) => [r.name, r.args])).toEqual([
      ['read_news_seen', {}],
      ['mark_news_seen', { until: UNTIL }],
    ]);
  });

  it('no row is nothing seen', async () => {
    const { client } = answeredClient(() => ({ body: [] }));
    expect(await remoteNewsRepository(client).seenUntil()).toBeNull();
  });

  it('a failure says what could not be done and why', async () => {
    const repo = remoteNewsRepository(answeredClient(() => refusal('P0001', 'caído')).client);
    await expect(repo.seenUntil()).rejects.toThrow('No se pudo leer qué novedades viste: caído');
    await expect(repo.markSeen(UNTIL)).rejects.toThrow(
      'No se pudo guardar qué novedades viste: caído',
    );
  });
});
