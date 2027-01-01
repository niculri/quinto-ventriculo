// «Publicaciones»: what waits, what has happened, each piece with its versions, and publishing, restoring or withdrawing
// pieces: all the ones the panel names or none.
import { Hono } from 'hono';
import {
  API_ROUTES as R,
  CardAnswer,
  PieceChangesQuery,
  PieceEntriesQuery,
  PieceHistoryQuery,
  PieceVersionParams,
  PublicationRequest,
} from '@qv/schema/http';
import type {
  AnsweredVersion,
  PieceChanges,
  PieceDetail,
  PieceEntries,
  PieceHistory,
  PublicationAnswer,
  PublicationRefusal,
  WaitingPieces,
} from '@qv/schema/http';
import type { AppContext } from '../../context';
import type { AppEnv } from '../../env';
import { apiError } from '../../http';
import { signImages } from '../../services/signImages';

const WHY: Record<PublicationRefusal, string> = {
  changed_since: 'cambió mientras la mirabas',
  not_ready: 'todavía se está preparando',
  withdrawn_image: 'usa una imagen retirada',
  goes_with: 'tiene una tarjeta que también está en otra: publica las dos juntas',
  needs_course: 'necesita que antes, o junto con ella, se publique su ramo',
  needs_design: 'necesita que antes, o junto con ella, se publique el diseño de las tarjetas',
  has_material: 'todavía tiene material publicado',
  address_taken: 'usa la dirección de otra que ya está en el sitio',
  unsupported_kind: 'es de un tipo que todavía no se publica así',
};

const NOT_UNDERSTOOD = apiError('invalid_publication', 'Ese pedido no se entiende.');

export function publicationsRoutes({ deps, mw, services }: AppContext) {
  const routes = new Hono<AppEnv>();
  const panel = [mw.session, mw.publishingAdmin] as const;
  const { signer, publishing, now } = deps;
  const withImages = <T>(answer: T) => signImages(answer, signer, now());

  routes.get(R.waitingPieces.pattern, ...panel, async (c) => {
    const pieces = await publishing.waiting();
    return c.json((await withImages({ pieces })) satisfies WaitingPieces);
  });

  routes.get(R.pieceHistory.pattern, ...panel, async (c) => {
    const query = PieceHistoryQuery.safeParse(c.req.query());
    if (!query.success) return c.json(NOT_UNDERSTOOD, 400);
    return c.json((await publishing.history(query.data)) satisfies PieceHistory);
  });

  routes.get(R.piece.pattern, ...panel, async (c) => {
    const piece = await publishing.piece(c.req.param('id'));
    if (!piece) return c.json(apiError('not_found', 'Esa pieza no existe.'), 404);
    return c.json(piece satisfies PieceDetail);
  });

  routes.get(R.pieceEntries.pattern, ...panel, async (c) => {
    const query = PieceEntriesQuery.safeParse(c.req.query());
    if (!query.success) return c.json(NOT_UNDERSTOOD, 400);
    const entries = await publishing.entries(c.req.param('id'), query.data.q);
    return c.json({ entries } satisfies PieceEntries);
  });

  routes.get(R.pieceChanges.pattern, ...panel, async (c) => {
    const params = PieceVersionParams.safeParse(c.req.param());
    const query = PieceChangesQuery.safeParse(c.req.query());
    if (!params.success || !query.success) return c.json(NOT_UNDERSTOOD, 400);
    const { id, version } = params.data;
    const after = query.data.after === undefined ? null : Number(query.data.after);
    const changes = await publishing.changes(id, Number(version), after);
    return c.json((await withImages(changes)) satisfies PieceChanges);
  });

  routes.post(R.answerPiece.pattern, ...panel, async (c) => {
    const params = PieceVersionParams.safeParse(c.req.param());
    const body = CardAnswer.safeParse(await c.req.json().catch(() => null));
    if (!params.success || !body.success) return c.json(NOT_UNDERSTOOD, 400);
    const { id, version } = params.data;
    const status = await publishing.answer(id, Number(version), body.data);
    if (!status) {
      return c.json(apiError('publication_refused', 'Esa pregunta ya se respondió.'), 409);
    }
    return c.json({ status } satisfies AnsweredVersion);
  });

  routes.post(R.publish.pattern, ...panel, async (c) => {
    const body = PublicationRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) {
      return c.json(NOT_UNDERSTOOD, 400);
    }
    const outcome = await publishing.publish(body.data, c.get('user').email);
    if ('refused' in outcome) {
      const { refused, item } = outcome;
      const message = `No se publicó nada: ${item} ${WHY[refused]}.`;
      return c.json({ ...apiError('publication_refused', message), reason: refused, item }, 409);
    }
    services.contentVersion.forget();
    const publishedIds = body.data.items.filter((i) => i.to !== null).map((i) => i.id);
    if (publishedIds.length > 0) {
      try {
        await deps.reportResolver.resolvePublished(publishedIds);
      } catch (e) {
        console.error(e);
      }
    }
    return c.json(outcome satisfies PublicationAnswer);
  });

  return routes;
}
