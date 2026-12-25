// The authentication service the web uses: the site's own login (./site.ts), or Supabase's (./supabase.ts).
import type { SessionUser } from '@qv/schema/http';

export type { SessionUser };

export interface Session {
  /** Null when the browser sends the session by itself, in its cookie. */
  token: string | null;
  user: SessionUser;
}

export interface SessionService {
  current(): Promise<Session | null>;
  subscribe(onChange: (s: Session | null) => void): () => void;
  /** The redirect to Google: the fallback when Google's button cannot be used. */
  signInWithGoogle(next: string): Promise<void>;
  /** Google's ID token from its button, with the raw nonce whose SHA-256 the token carries. */
  signInWithIdToken(idToken: string, nonce: string): Promise<void>;
  signOut(): Promise<void>;
}
