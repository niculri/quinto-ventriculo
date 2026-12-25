// The panel publishes, restores or withdraws pieces: all the ones it names or none.
import { Hono } from 'hono';
import { API_ROUTES as R, PublicationRequest } from '@qv/schema/http';
import type { PublicationAnswer, PublicationRefusal } from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';

const WHY: Record<PublicationRefusal, string> = {
  changed_since: 'cambió mientras la mirabas',
  not_ready: 'todavía se está preparando',
  withdrawn_image: 'usa una imagen retirada',
  goes_with: 'tiene una tarjeta que también está en otra: publica las dos juntas',
  needs_course: 'necesita que antes, o junto con ella, se publique su ramo',
  has_material: 'todavía tiene material publicado',
  address_taken: 'usa la dirección de otra que ya está en el sitio',
  unsupported_kind: 'es de un tipo que todavía no se publica así',
};

export function publicationsRoutes({ deps, mw, services }: AppContext) {
  const routes = new Hono<AppEnv>();

  routes.post(R.publish.pattern, mw.session, mw.publishingAdmin, async (c) => {
    const body = PublicationRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) {
      return c.json(apiError('invalid_publication', 'Ese pedido no se entiende.'), 400);
    }
    const outcome = await deps.publishing.publish(body.data, c.get('user').email);
    if ('refused' in outcome) {
      const { refused, item } = outcome;
      const message = `No se publicó nada: ${item} ${WHY[refused]}.`;
      return c.json({ ...apiError('publication_refused', message), reason: refused, item }, 409);
    }
    services.contentVersion.forget();
    return c.json(outcome satisfies PublicationAnswer);
  });

  return routes;
}
