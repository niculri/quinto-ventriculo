// «Atlas anatomía»: the books, a search and a plate, with their images signed. The search is not kept in the shared
// cache (what a student types), the books and the plates are.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { PLATE_PAGE_SIZE, PlateId } from '@qv/schema/plates';
import type { PlateBooks } from '@qv/schema/plates';
import { API_ROUTES as R, PLATE_QUERY_WORDS, PlateSearchQuery } from '@qv/schema/http';
import type { AppContext } from '../context';
import type { Dependencies } from '../dependencies';
import type { AppEnv } from '../env';
import { JSON_TYPE, apiError } from '../http';
import { asksPublished } from '../middleware/preview';
import type { JsonBody } from '../ports/content';
import type { PlateRepository } from '../ports/plates';

/** The draft's plates for the administrator in the admin mode, as the other material. */
const platesOf = (deps: Dependencies, c: Context<AppEnv>): PlateRepository =>
  c.get('preview') && !asksPublished(c) ? deps.platesPreview : deps.plates;

const text = async (body: JsonBody) =>
  typeof body === 'string' ? body : await new Response(body).text();

export function platesRoutes({ deps, mw }: AppContext) {
  const routes = new Hono<AppEnv>();
  const signed = async (body: JsonBody) => deps.signer.signJsonMedia(await text(body), deps.now());

  routes.get(
    R.plateBooks.pattern,
    mw.session,
    mw.visibleContent,
    mw.revalidate,
    mw.shared,
    async (c) => c.json({ books: await platesOf(deps, c).books() } satisfies PlateBooks),
  );

  routes.get(R.plateSearch.pattern, mw.session, mw.visibleContent, mw.revalidate, async (c) => {
    const query = PlateSearchQuery.safeParse({
      q: c.req.query('q'),
      books: c.req.query('books'),
      subject: c.req.query('subject'),
      cursor: c.req.query('cursor'),
      literal: c.req.query('literal'),
    });
    if (!query.success) {
      const tooLong = query.error.issues.some((i) => i.path[0] === 'q');
      return tooLong
        ? c.json(
            apiError(
              'plate_search_too_long',
              `Busca con ${String(PLATE_QUERY_WORDS)} palabras o menos.`,
            ),
            400,
          )
        : c.json(apiError('invalid_plate_search', 'Esa búsqueda de láminas no es válida.'), 400);
    }
    const { q, books, subject, cursor, literal } = query.data;
    const body = await platesOf(deps, c).searchJson({
      query: q,
      books,
      subject: subject ?? null,
      after: cursor,
      limit: PLATE_PAGE_SIZE,
      literal,
    });
    return c.body(await signed(body), 200, JSON_TYPE);
  });

  routes.get(
    R.plate.pattern,
    mw.session,
    mw.visibleContent,
    mw.revalidate,
    mw.shared,
    async (c) => {
      const id = PlateId.safeParse(c.req.param('id'));
      if (!id.success) return c.json(apiError('invalid_plate', 'Esa lámina no existe.'), 400);
      const body = await platesOf(deps, c).plateJson(id.data);
      if (body === null) return c.json(apiError('not_found', 'Esa lámina no existe.'), 404);
      return c.body(await signed(body), 200, JSON_TYPE);
    },
  );

  return routes;
}
