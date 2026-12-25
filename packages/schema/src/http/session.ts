// The site's own sign-in: what the browser sends with Google's button and who it is told the session belongs to. The
// session itself travels in a cookie that no script reads.
import { z } from 'zod';

export const SessionUser = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string().nullable(),
  avatar: z.string().nullable(),
  createdAt: z.string().nullable(),
  /** The last time they signed in or the session was renewed. */
  lastSeenAt: z.string().nullable(),
});
export type SessionUser = z.infer<typeof SessionUser>;

export const SessionAnswer = z.object({ user: SessionUser.nullable() });
export type SessionAnswer = z.infer<typeof SessionAnswer>;

const text = z.string().min(1).nullish().catch(null);
/** A session as the users' database gives it (db/users/aws, schema `login`). */
export const StoredSession = z
  .object({
    id: z.uuid(),
    session_id: z.uuid(),
    email: z.string(),
    created_at: z.string().nullable(),
    last_seen_at: z.string().nullable(),
    meta: z.object({ full_name: text, avatar_url: text }),
    renewed: z.boolean().default(false),
  })
  .transform((u) => ({
    id: u.session_id,
    renewed: u.renewed,
    user: {
      id: u.id,
      email: u.email,
      name: u.meta.full_name ?? null,
      avatar: u.meta.avatar_url ?? null,
      createdAt: u.created_at,
      lastSeenAt: u.last_seen_at,
    },
  }));
export const StoredEntry = z.union([
  z.object({ refused: z.enum(['account', 'domain']) }),
  z.object({ user: StoredSession }),
]);

/** Google's ID token, with the raw nonce whose SHA-256 the token carries. */
export const GoogleSignIn = z.object({
  idToken: z.string().max(8192),
  nonce: z.string().min(16).max(200),
});
export type GoogleSignIn = z.infer<typeof GoogleSignIn>;

/** What Google posts back after the redirect: the ID token, or the reason there is none. */
export const GoogleReturn = z.object({
  state: z.string().max(200),
  id_token: z.string().max(8192),
});

/** The session's cookie (`__Host-` before it), and the one the web may read, which only says that there is a session. */
export const SESSION_COOKIE = 'qv-session';
export const SIGNED_IN_COOKIE = 'qv-signed-in';

/** An internal route of the site; the browser strips tabs and newlines, so «/\t/x.site» would be «//x.site». */
export const InternalPath = z
  .string()
  .max(2000)
  .refine(
    (path) =>
      path.startsWith('/') &&
      !path.startsWith('//') &&
      !path.includes('\\') &&
      !Array.from(path).some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f),
  );
