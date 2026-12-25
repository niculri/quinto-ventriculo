// The importer uploads a version of a piece: what is badly made does not come in, so nobody finds it at publishing.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  API_ROUTES as R,
  IMPORT_KEY_HEADER,
  PIECE_BODY_BYTES,
  PieceUpload,
  pieceId,
} from '@qv/schema/http';
import type { AddedVersion } from '@qv/schema/http';
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import type { AppContext } from '../context';
import type { AppEnv } from '../env';
import { apiError } from '../http';
import type { MediaStore } from '../ports/media';
import { sameSecret } from '../services/sameSecret';

/** Images asked for at once. */
const AT_ONCE = 32;
const SHOWN = 5;

async function missingOf(media: MediaStore, keys: readonly string[]): Promise<string[]> {
  const missing: string[] = [];
  for (let i = 0; i < keys.length; i += AT_ONCE) {
    const some = keys.slice(i, i + AT_ONCE);
    const there = await Promise.all(some.map((key) => media.has!(key)));
    missing.push(...some.filter((_, n) => !there[n]));
  }
  return missing;
}

function shapeError(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const { path, message } = error.issues[0]!;
  return `${path.map(String).join('.') || 'la pieza'}: ${message}`;
}

export function importRoutes({ deps }: AppContext) {
  const routes = new Hono<AppEnv>();

  routes.post(
    R.addVersion.pattern,
    async (c, next) => {
      c.header('Cache-Control', 'no-store');
      const key = c.req.header(IMPORT_KEY_HEADER);
      // As if it did not exist, like the panel's routes.
      if (!deps.importKey || !key || !(await sameSecret(key, deps.importKey))) {
        return c.json(apiError('not_found', 'No existe esa ruta.'), 404);
      }
      return next();
    },
    bodyLimit({
      maxSize: PIECE_BODY_BYTES,
      onError: (c) => c.json(apiError('invalid_piece', 'La pieza es demasiado grande.'), 413),
    }),
    async (c) => {
      const parsed = PieceUpload.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) {
        return c.json(apiError('invalid_piece', shapeError(parsed.error)), 422);
      }
      const piece = parsed.data;
      if (pieceId(piece) !== c.req.param('id')) {
        return c.json(apiError('invalid_piece', 'La dirección nombra otra pieza.'), 422);
      }
      if (piece.schemaVersion > CONTENT_SCHEMA_VERSION) {
        const message = 'La pieza viene en un formato que este sitio todavía no lee.';
        return c.json(apiError('invalid_piece', message), 422);
      }
      if (/imaios/i.test(JSON.stringify(piece.document))) {
        return c.json(
          apiError('piece_imaios', 'Nombra IMAIOS: esas imágenes no se publican.'),
          422,
        );
      }
      const missing = await missingOf(deps.media, piece.media);
      if (missing.length) {
        const some = missing.slice(0, SHOWN).join(', ');
        const message = `Faltan ${String(missing.length)} imágenes: ${some}`;
        return c.json(apiError('images_missing', message), 422);
      }
      return c.json((await deps.publishing.add(piece)) satisfies AddedVersion);
    },
  );

  return routes;
}
