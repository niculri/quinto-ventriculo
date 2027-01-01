// Records authenticated material fetches per student for the C12 access audit (non-blocking).
import { createMiddleware } from 'hono/factory';
import type { MaterialKind } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { AppEnv } from '../env';
import { verifiedSession } from './authenticate';

const MATERIAL_PATTERNS: readonly [RegExp, MaterialKind][] = [
  [/^\/api\/notes\/.+/, 'note'],
  [/^\/api\/decks\/.+/, 'deck'],
  [/^\/api\/(?:cards\/.+|anki\/index\/.+)/, 'card'],
  [/^\/api\/quizzes\/.+/, 'quiz'],
  [/^\/api\/plates\/(?!books$|search$).+/, 'plate'],
  [/^\/api\/media\/.+/, 'media'],
];

export function classifyMaterialPath(path: string): MaterialKind | null {
  for (const [pattern, kind] of MATERIAL_PATTERNS) {
    if (pattern.test(path)) return kind;
  }
  return null;
}

export function recordMaterialAccess(deps: Dependencies) {
  return createMiddleware<AppEnv>(async (c, next) => {
    await next();
    if (c.req.method !== 'GET' || c.res.status !== 200 || c.get('preview')) return;
    const kind = classifyMaterialPath(c.req.path);
    if (!kind) return;
    const { user } = await verifiedSession(deps, c);
    if (user) deps.accessAudit.record({ userId: user.id, kind });
  });
}
