// The login through Supabase Auth (Google's button, or the redirect), while the site still runs on it.
import { createClient } from '@supabase/supabase-js';
import type { Session as SupabaseSession, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@qv/db-types/users';
import { storageKeys } from '../../../shared/lib/storage';
import { lastSeenAt } from '../model/lastSeen';
import type { Session, SessionService } from './service';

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

export function supabaseSession(url: string | undefined, key: string | undefined): SessionService {
  if (!url || !key) {
    throw new Error('Faltan VITE_USERS_SUPABASE_URL y VITE_USERS_SUPABASE_PUBLISHABLE_KEY.');
  }
  return supabaseSessionService(
    createClient<Database>(url, key, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  );
}
