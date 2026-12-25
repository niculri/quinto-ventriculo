// The gate of the content: a valid session of a student who may enter, and the repository the request reads from.
import { createMiddleware } from 'hono/factory';
import type { ErrorCode } from '@qv/schema/http';
import type { Dependencies } from '../dependencies';
import type { AppEnv } from '../env';
import { apiError } from '../http';
import { checkAccess } from './access';
import { UNAUTHENTICATED_MESSAGE, authenticate } from './authenticate';
import type { Guard } from './guard';
import { selectRepository } from './preview';

/** The site's own tokens last as long as the session: one that was closed is only known by asking. */
const checkOpen =
  (deps: Dependencies): Guard =>
  async (c) => {
    if (!deps.configured.signIn) return undefined;
    const { accounts, tokens } = deps.signIn;
    let refused: { code: ErrorCode; message: string; status: 401 | 503 };
    try {
      if (await accounts.isOpen(tokens.sessionOf(c.get('token')), c.get('user').id)) {
        return undefined;
      }
      refused = { code: 'unauthenticated', message: UNAUTHENTICATED_MESSAGE, status: 401 };
    } catch (e) {
      console.error(e);
      const message = 'No se pudo comprobar tu sesión. Intenta de nuevo en un rato.';
      refused = { code: 'access_unavailable', message, status: 503 };
    }
    c.header('Cache-Control', 'no-store');
    return c.json(apiError(refused.code, refused.message), refused.status);
  };

/** An open session and nothing else: for what the database itself checks. */
export function requireSignIn(deps: Dependencies) {
  const step = authenticate(deps);
  const open = checkOpen(deps);
  return createMiddleware<AppEnv>(async (c, next) => (await step(c)) ?? (await open(c)) ?? next());
}

export function requireSession(deps: Dependencies) {
  const steps = [authenticate(deps), checkAccess(deps), selectRepository(deps)];
  return createMiddleware<AppEnv>(async (c, next) => {
    for (const step of steps) {
      const refused = await step(c);
      if (refused) return refused;
    }
    await next();
  });
}
