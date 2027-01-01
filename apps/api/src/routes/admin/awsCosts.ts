// Administration → Uso «Costos de AWS»: Cost Explorer monthly spend and forecast (QV-F012).
import { Hono } from 'hono';
import { API_ROUTES as R } from '@qv/schema/http';
import type { AwsCostsReport } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';

export function awsCostsRoutes({ deps, mw }: AppContext) {
  return new Hono<AppEnv>().get(R.awsCosts.pattern, mw.session, mw.awsCostsAdmin, async (c) => {
    try {
      return c.json((await deps.awsCostsReader.read()) satisfies AwsCostsReport);
    } catch (e) {
      console.error(e);
      return c.json(
        apiError(
          'usage_unavailable',
          'No se pudieron leer los costos de AWS. Intenta de nuevo en un rato.',
        ),
        503,
      );
    }
  });
}
