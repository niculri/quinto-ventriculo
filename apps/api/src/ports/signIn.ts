// The site's own login: who Google says someone is, the accounts with their sessions, and the token that carries one.
import type { SessionUser } from '@qv/schema/http';

/** As long as a session lasts in the database without being used (`login.lasts`). */
export const SESSION_SECONDS = 90 * 24 * 3600;
/** What someone has to choose the account in Google's page. */
export const ATTEMPT_SECONDS = 600;

export interface GoogleAccount {
  sub: string;
  email: string;
  name: string | null;
  picture: string | null;
}

export interface GoogleIdentity {
  /** The address that asks for the account; Google posts its answer to `returnTo`. */
  redirect(returnTo: string, state: string, hashedNonce: string): string;
  /** Null when the ID token is not Google's, for this site, or of this attempt. */
  verify(idToken: string, hashedNonce: string): Promise<GoogleAccount | null>;
}

export interface OpenSession {
  id: string;
  user: SessionUser;
}

/** `account`: of the domain and not invited (or blocked); `domain`: of any other. */
export type Entered = OpenSession | { refused: 'account' | 'domain' };

export interface Accounts {
  enter(
    account: GoogleAccount,
    device: { userAgent: string | null; address: string | null },
  ): Promise<Entered>;
  /** Null when it is no longer open; `renewed` when using it moved its end. */
  use(sessionId: string, userId: string): Promise<(OpenSession & { renewed: boolean }) | null>;
  /** Asked on each request, and remembered for some seconds by each process: one closed in another lasts those here. */
  isOpen(sessionId: string, userId: string): Promise<boolean>;
  /** Closes every session of the account, if this one is still open. */
  leave(sessionId: string, userId: string): Promise<void>;
}

/** A redirect to Google that has not come back. */
export interface Attempt {
  state: string;
  hashedNonce: string;
  next: string;
}

export interface SessionTokens {
  issue(session: OpenSession): Promise<string>;
  /** The session in a token already verified. */
  sessionOf(token: string): string;
  issueAttempt(attempt: Attempt): Promise<string>;
  readAttempt(token: string): Promise<Attempt | null>;
}

export interface SignIn {
  google: GoogleIdentity;
  accounts: Accounts;
  tokens: SessionTokens;
}

/** Its routes do not exist: nothing asks it for anything. */
export const NO_SIGN_IN = {} as SignIn;
