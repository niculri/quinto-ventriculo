// `/api/auth`: entering with Google (its button's token, or the redirect and its return), whose session it is, and
// leaving. The session goes in a cookie no script reads; a second one only tells the web that there is a session.
import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import {
  API_ROUTES as R,
  GoogleReturn,
  GoogleSignIn,
  InternalPath,
  SESSION_COOKIE,
  SIGNED_IN_COOKIE,
  apiPaths,
} from '@qv/schema/http';
import type { SessionAnswer } from '@qv/schema/http';
import type { AppContext } from '../context';
import type { Dependencies } from '../dependencies';
import type { AppEnv } from '../env';
import { apiError } from '../http';
import { fromTheSite, siteOf, verifiedSession } from '../middleware/authenticate';
import { ATTEMPT_SECONDS, SESSION_SECONDS } from '../ports/signIn';
import type { Entered, GoogleAccount, OpenSession } from '../ports/signIn';

const ATTEMPT_COOKIE = 'qv-google';
/** Google posts its answer from its own page: only a `None` cookie comes with it. */
const ATTEMPT_OPTIONS = { path: '/', secure: true, httpOnly: true, sameSite: 'None' } as const;
const COOKIE = { path: '/', secure: true, sameSite: 'Lax' } as const satisfies CookieOptions;

const MESSAGES = {
  invalid: 'Google no confirmó tu cuenta. Intenta de nuevo.',
  account: 'Esta cuenta no tiene acceso a El Quinto Ventrículo.',
  domain: 'Entra con tu cuenta @ug.uchile.cl.',
};

const limitBody = bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.body(null, 413) });

async function sha256Hex(value: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

const random = () => crypto.randomUUID() + crypto.randomUUID();

async function keep(deps: Dependencies, c: Context<AppEnv>, session: OpenSession) {
  const token = await deps.signIn.tokens.issue(session);
  const lasts = { ...COOKIE, maxAge: SESSION_SECONDS };
  setCookie(c, SESSION_COOKIE, token, { ...lasts, httpOnly: true, prefix: 'host' });
  setCookie(c, SIGNED_IN_COOKIE, '1', lasts);
}

function forget(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { ...COOKIE, prefix: 'host' });
  deleteCookie(c, SIGNED_IN_COOKIE, COOKIE);
}

function enter(deps: Dependencies, c: Context<AppEnv>, account: GoogleAccount): Promise<Entered> {
  return deps.signIn.accounts.enter(account, {
    userAgent: c.req.header('User-Agent') ?? null,
    address: deps.clientAddress((name) => c.req.header(name)) ?? null,
  });
}

/** The web's notices, by their code (`features/session/model/notices.ts`). */
const landing = (notice: 'google' | 'refused' | 'domain') => `/?notice=${notice}`;

function redirectRoutes(deps: Dependencies) {
  return new Hono<AppEnv>()
    .get(R.googleRedirect.pattern, async (c) => {
      const next = InternalPath.safeParse(c.req.query('next'));
      const attempt = { state: random(), hashedNonce: random(), next: next.data ?? '/' };
      const token = await deps.signIn.tokens.issueAttempt(attempt);
      setCookie(c, ATTEMPT_COOKIE, token, {
        ...ATTEMPT_OPTIONS,
        maxAge: ATTEMPT_SECONDS,
        prefix: 'host',
      });
      const returnTo = siteOf(deps, c) + apiPaths.googleReturn();
      return c.redirect(
        deps.signIn.google.redirect(returnTo, attempt.state, attempt.hashedNonce),
        302,
      );
    })
    .post(R.googleReturn.pattern, limitBody, async (c) => {
      const kept = getCookie(c, ATTEMPT_COOKIE, 'host');
      deleteCookie(c, ATTEMPT_COOKIE, { ...ATTEMPT_OPTIONS, prefix: 'host' });
      const attempt = kept ? await deps.signIn.tokens.readAttempt(kept) : null;
      const said = GoogleReturn.safeParse(await c.req.parseBody().catch(() => null));
      if (!attempt || !said.success || said.data.state !== attempt.state) {
        return c.redirect(landing('google'), 303);
      }
      const account = await deps.signIn.google.verify(said.data.id_token, attempt.hashedNonce);
      if (!account) return c.redirect(landing('google'), 303);
      const entered = await enter(deps, c, account);
      if ('refused' in entered) {
        return c.redirect(landing(entered.refused === 'account' ? 'refused' : 'domain'), 303);
      }
      await keep(deps, c, entered);
      return c.redirect(attempt.next, 303);
    });
}

export function signInRoutes({ deps }: AppContext) {
  const routes = new Hono<AppEnv>();
  routes.use('/auth/*', async (c, next) => {
    if (!deps.configured.signIn) return c.notFound();
    c.header('Cache-Control', 'no-store');
    return next();
  });
  return routes
    .get(R.session.pattern, async (c) => {
      const { token, user } = await verifiedSession(deps, c);
      const { accounts, tokens } = deps.signIn;
      const open = token && user ? await accounts.use(tokens.sessionOf(token), user.id) : null;
      if (!open) forget(c);
      else if (open.renewed) await keep(deps, c, open);
      return c.json({ user: open?.user ?? null } satisfies SessionAnswer);
    })
    .post(R.googleToken.pattern, limitBody, async (c) => {
      if (!fromTheSite(deps, c)) return c.body(null, 403);
      const asked = GoogleSignIn.safeParse(await c.req.json().catch(() => null));
      const account =
        asked.success &&
        (await deps.signIn.google.verify(asked.data.idToken, await sha256Hex(asked.data.nonce)));
      if (!account) return c.json(apiError('invalid_sign_in', MESSAGES.invalid), 401);
      const entered = await enter(deps, c, account);
      if ('refused' in entered) {
        const code = entered.refused === 'account' ? 'sign_in_refused' : 'sign_in_domain';
        return c.json(apiError(code, MESSAGES[entered.refused]), 403);
      }
      await keep(deps, c, entered);
      return c.json({ user: entered.user } satisfies SessionAnswer);
    })
    .post(R.signOut.pattern, async (c) => {
      if (!fromTheSite(deps, c)) return c.body(null, 403);
      // Whatever happens next, this browser is left without it.
      forget(c);
      const { token, user } = await verifiedSession(deps, c);
      const { accounts, tokens } = deps.signIn;
      if (token && user) await accounts.leave(tokens.sessionOf(token), user.id);
      return c.body(null, 204);
    })
    .route('/', redirectRoutes(deps));
}
