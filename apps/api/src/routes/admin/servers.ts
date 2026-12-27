// The panel's «Servidores»: how the site runs on AWS in the last day, week or month.
import { Hono } from 'hono';
import { API_ROUTES as R, ServersQuery } from '@qv/schema/http';
import type { ServersReport } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';

export function serversRoutes({ mw, services }: AppContext) {
  return new Hono<AppEnv>().get(R.servers.pattern, mw.session, mw.serversAdmin, async (c) => {
    const query = ServersQuery.safeParse({ range: c.req.query('range') });
    if (!query.success) {
      return c.json(apiError('invalid_period', 'Ese periodo no existe: día, semana o mes.'), 400);
    }
    try {
      return c.json((await services.servers.read(query.data.range)) satisfies ServersReport);
    } catch (e) {
      console.error(e);
      return c.json(
        apiError(
          'servers_unavailable',
          'No se pudieron leer los datos de los servidores. Intenta de nuevo en un rato.',
        ),
        503,
      );
    }
  });
}
