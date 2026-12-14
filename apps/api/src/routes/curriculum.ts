// `GET /api/curriculum`: the degree's curriculum, the same for every student; 404 while none is published.
import { Hono } from 'hono';
import type { Curriculum } from '@qv/schema/curriculum';
import { API_ROUTES as R } from '@qv/schema/http';
import { apiError } from '../http';
import type { AppContext } from '../context';
import type { AppEnv } from '../env';

export function curriculumRoutes({ mw }: AppContext) {
  return new Hono<AppEnv>().get(
    R.curriculum.pattern,
    mw.session,
    mw.visibleContent,
    mw.revalidate,
    mw.shared,
    async (c) => {
      const curriculum = await c.get('repository').curriculum();
      if (!curriculum) return c.json(apiError('not_found', 'La malla no está publicada.'), 404);
      return c.json(curriculum satisfies Curriculum);
    },
  );
}
