// Administration → Uso «Descargas y actividad inusual»: per-student 7-day material download summary (C12).
import { Hono } from 'hono';
import { API_ROUTES as R } from '@qv/schema/http';
import type { AccessAuditReport } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';

export function accessAuditRoutes({ deps, mw }: AppContext) {
  return new Hono<AppEnv>().get(
    R.accessAudit.pattern,
    mw.session,
    mw.accessAuditAdmin,
    async (c) => {
      try {
        return c.json((await deps.accessAuditReader.read()) satisfies AccessAuditReport);
      } catch (e) {
        console.error(e);
        return c.json(
          apiError(
            'usage_unavailable',
            'No se pudo leer el registro de descargas. Intenta de nuevo en un rato.',
          ),
          503,
        );
      }
    },
  );
}
