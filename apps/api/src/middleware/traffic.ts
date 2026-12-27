// Measures every answer of the API but those of the health checks, which nobody is waiting for.
import { createMiddleware } from 'hono/factory';
import { API_PREFIX } from '@qv/schema/http';
import type { TrafficArea } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { AppEnv } from '../env';

const AREAS: Record<string, TrafficArea | null> = {
  health: null,
  admin: 'panel',
  import: 'panel',
  rpc: 'student',
  me: 'student',
  auth: 'student',
  usage: 'student',
  'client-error': 'student',
};

function areaOf(path: string): TrafficArea | null {
  const first = path.slice(API_PREFIX.length + 1).split('/')[0]!;
  return Object.hasOwn(AREAS, first) ? AREAS[first]! : 'material';
}

export const measureTraffic = ({ traffic }: Pick<Dependencies, 'traffic'>) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const started = performance.now();
    await next();
    const area = areaOf(c.req.path);
    if (area) traffic.record({ area, status: c.res.status, ms: performance.now() - started });
  });
