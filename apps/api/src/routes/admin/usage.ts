// The panel's «Uso»: how the site is used, as kept every 10 minutes, and computed now when «Recalcular» asks it.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { UsageReport } from '@qv/schema';
import { API_ROUTES as R } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError, inBackground } from '../../http';

export function usageRoutes({ mw, services }: AppContext) {
  const answer = async (c: Context<AppEnv>, fresh: boolean) => {
    const reading = await services.usage.read(c.get('token'), { fresh });
    if (!reading.ok) {
      return c.json(
        apiError(
          'usage_unavailable',
          'No se pudieron leer las cifras de uso. Intenta de nuevo en un rato.',
        ),
        503,
      );
    }
    if (reading.refresh) await inBackground(c, reading.refresh());
    return c.json(reading.report satisfies UsageReport);
  };
  return new Hono<AppEnv>()
    .get(R.usage.pattern, mw.session, mw.usageAdmin, (c) => answer(c, false))
    .post(R.usageRefresh.pattern, mw.session, mw.usageAdmin, (c) => answer(c, true));
}
