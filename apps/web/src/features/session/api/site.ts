// The site's own login: the session is in a cookie no script reads, so the API says whose it is. Who it was the last
// time is kept in the browser, to show the page at once while the API is asked.
import { ACCOUNT_REFUSED_CODE, ALLOWED_DOMAIN, ApiError } from '@qv/schema';
import { ErrorCode, SIGNED_IN_COOKIE, SessionAnswer, SessionUser, apiPaths } from '@qv/schema/http';
import { storageKeys } from '../../../shared/lib/storage';
import type { Session, SessionService } from './service';

const KEY = storageKeys.sessionUser;
/** How often a page left open asks whether its session is still open; it also moves its end. */
const CHECK_EVERY_MS = 10 * 60_000;

/** What `noticeForError` reads: the same words Supabase's refusals bring. */
const REFUSALS = new Map<string, string>([
  [ErrorCode.enum.sign_in_refused, ACCOUNT_REFUSED_CODE],
  [ErrorCode.enum.sign_in_domain, ALLOWED_DOMAIN],
]);

function storedUser(text: string | null): SessionUser | null {
  try {
    const user = SessionUser.safeParse(JSON.parse(text ?? 'null'));
    return user.success ? user.data : null;
  } catch {
    return null;
  }
}

function readKept(key: string = KEY): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // kept only by this page
  }
}

const sessionOf = (user: SessionUser | null): Session | null => user && { token: null, user };
const hasCookie = () => document.cookie.split('; ').includes(`${SIGNED_IN_COOKIE}=1`);

export function siteSessionService(
  doFetch: typeof fetch = (...request) => fetch(...request),
  goTo: (address: string) => void = (address) => window.location.assign(address),
): SessionService {
  const listeners = new Set<(s: Session | null) => void>();
  let user = storedUser(readKept());
  /** Entering or leaving makes an answer asked before it worthless. */
  let turn = 0;
  let checking: Promise<void> | null = null;
  let checkedAt = 0;

  function become(next: SessionUser | null) {
    turn += 1;
    const changed = JSON.stringify(next) !== JSON.stringify(user);
    user = next;
    write(KEY, next && JSON.stringify(next));
    if (changed) listeners.forEach((listen) => listen(sessionOf(next)));
  }

  async function check() {
    const asked = turn;
    const r = await doFetch(apiPaths.session(), { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    const answer = SessionAnswer.parse(await r.json());
    if (asked === turn) become(answer.user);
  }

  /** False when the API did not hear it: the cookie is still there, and only the API can take it. */
  async function leave() {
    const left = await doFetch(apiPaths.signOut(), { method: 'POST' }).then(
      (r) => r.ok,
      () => false,
    );
    write(storageKeys.leaving, left ? null : '1');
  }

  // Another tab entered or left.
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) become(storedUser(readKept()));
  });

  return {
    async current() {
      if (user) {
        // Without an answer (offline, the API down) it stays: each request says by itself if the session is over.
        if (Date.now() - checkedAt > CHECK_EVERY_MS) {
          checkedAt = Date.now();
          void check().catch(() => undefined);
        }
      } else if (readKept(storageKeys.leaving)) {
        await leave();
      } else if (hasCookie()) {
        checking ??= check().finally(() => {
          checking = null;
        });
        await checking;
      }
      return sessionOf(user);
    },
    subscribe(listen) {
      listeners.add(listen);
      if (user) listen(sessionOf(user));
      return () => listeners.delete(listen);
    },
    async signInWithGoogle(next) {
      goTo(apiPaths.googleRedirect(next));
      return Promise.resolve();
    },
    async signInWithIdToken(idToken, nonce) {
      const r = await doFetch(apiPaths.googleToken(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, nonce }),
      });
      const body: unknown = await r.json().catch(() => null);
      if (!r.ok) {
        const said = ApiError.safeParse(body);
        const refusal = said.success ? REFUSALS.get(said.data.error) : undefined;
        throw new Error(refusal ?? String(r.status));
      }
      write(storageKeys.leaving, null);
      become(SessionAnswer.parse(body).user);
    },
    async signOut() {
      // Even if the API does not answer, this browser no longer shows the account.
      await leave();
      document.cookie = `${SIGNED_IN_COOKIE}=; Max-Age=0; Path=/; Secure`;
      become(null);
    },
  };
}
