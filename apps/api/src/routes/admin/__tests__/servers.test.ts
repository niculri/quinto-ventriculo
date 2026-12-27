// Tests for GET /api/admin/servers, and for what the API measures of its own answers.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServersReport } from '@qv/schema/http';
import { demoServers, demoTraffic } from '../../../adapters/memory/servers';
import type { TrafficMeter } from '../../../ports/traffic';
import { ADMIN, STUDENT, appWith, get } from '../../../test/usageApp';

const measured = () => ({ serverMetrics: demoServers(), trafficReader: demoTraffic() });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/admin/servers', () => {
  it('only for an administrator, and only where the servers are measured', async () => {
    const { app } = appWith(measured());
    const r = await get(app, '/api/admin/servers?range=week', ADMIN);
    expect(ServersReport.parse(await r.json()).steps).toHaveLength(56);
    expect((await get(app, '/api/admin/servers?range=week', STUDENT)).status).toBe(404);
    expect((await get(appWith().app, '/api/admin/servers?range=week', ADMIN)).status).toBe(404);
  });

  it('refuses a period there is not, and says it when they cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { app } = appWith(measured());
    expect((await get(app, '/api/admin/servers?range=year', ADMIN)).status).toBe(400);
    const down = appWith({ serverMetrics: { read: () => Promise.reject(new Error('down')) } }).app;
    const r = await get(down, '/api/admin/servers?range=day', ADMIN);
    expect([r.status, await r.json()]).toMatchObject([503, { error: 'servers_unavailable' }]);
  });
});

describe('the traffic', () => {
  it('counts each answer in its part, but not the health checks', async () => {
    const record = vi.fn<TrafficMeter['record']>();
    const { app } = appWith({ traffic: { record } });
    for (const path of ['health', 'siteless', 'me', 'admin/usage', 'constructor'])
      await get(app, `/api/${path}`, STUDENT);
    expect(record.mock.calls.map(([a]) => [a.area, a.status])).toEqual([
      ['material', 404],
      ['student', 200],
      ['panel', 404],
      ['material', 404],
    ]);
    expect(record.mock.calls[0]![0].ms).toBeGreaterThanOrEqual(0);
  });
});
