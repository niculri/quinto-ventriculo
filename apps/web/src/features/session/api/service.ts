// The authentication service the web uses, and its Supabase implementation (Google's button, or the redirect).
import type { Session as SupabaseSession, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { storageKeys } from '../../../shared/lib/storage';
import { lastSeenAt } from '../model/lastSeen';

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  createdAt: string | null;
  /** The last sign-in or the last renewal of the session, whichever came later. */
  lastSeenAt: string | null;
}

export interface Session {
  token: string;
  user: SessionUser;
}

export interface SessionService {
  current(): Promise<Session | null>;
  subscribe(onChange: (s: Session | null) => void): () => void;
  /** The redirect to Google through Supabase Auth: the fallback when Google's button cannot be used. */
  signInWithGoogle(next: string): Promise<void>;
  /** Google's ID token from its button, with the raw nonce whose SHA-256 the token carries. */
  signInWithIdToken(idToken: string, nonce: string): Promise<void>;
  signOut(): Promise<void>;
}

function toSession(s: SupabaseSession | null): Session | null {
  if (!s) return null;
  // Auth's metadata is typed `any`: read as `unknown`, each field is checked before use.
  const m: Record<string, unknown> = s.user.user_metadata;
  const text = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    token: s.access_token,
    user: {
      id: s.user.id,
      email: s.user.email ?? '',
      name: text(m.full_name) ?? text(m.name),
      avatar: text(m.avatar_url) ?? text(m.picture),
      createdAt: text(s.user.created_at),
      lastSeenAt: lastSeenAt(text(s.user.last_sign_in_at), s.access_token),
    },
  };
}

export function supabaseSessionService(client: SupabaseClient<Database>): SessionService {
  return {
    async current() {
      const { data } = await client.auth.getSession();
      return toSession(data.session);
    },
    subscribe(onChange) {
      const { data } = client.auth.onAuthStateChange((_event, s) => onChange(toSession(s)));
      return () => data.subscription.unsubscribe();
    },
    async signInWithGoogle(next) {
      try {
        sessionStorage.setItem(storageKeys.signInNext, next);
      } catch {
        // goes back home
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          // Without `hd`: invited @uchile.cl teachers come too; who enters is decided by the users' database.
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    },
    async signInWithIdToken(idToken, nonce) {
      const { error } = await client.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
        nonce,
      });
      if (error) throw error;
    },
    async signOut() {
      await client.auth.signOut();
    },
  };
}
