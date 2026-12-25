// The site's own session tokens: signed here, with the claims the database's functions read. Whether the session is
// still open is asked to the database, as with any other token.
import { SignJWT, decodeJwt, jwtVerify } from 'jose';
import type { JWTPayload } from 'jose';
import { isAllowedEmail } from '@qv/schema';
import type { SessionVerifier } from '../../ports/session';
import { ATTEMPT_SECONDS, SESSION_SECONDS } from '../../ports/signIn';
import type { Attempt, SessionTokens } from '../../ports/signIn';

const ISSUER = 'quinto-ventriculo';

export function signedSessions(secret: string): SessionVerifier & SessionTokens {
  // Short, it could be guessed from any token.
  if (secret.length < 32) throw new Error('The secret of the sessions needs 32 characters');
  const key = new TextEncoder().encode(secret);
  const sign = (claims: JWTPayload, audience: string, seconds: number) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(`${String(seconds)}s`)
      .sign(key);
  const read = async <T>(token: string, audience: string) => {
    try {
      const options = { issuer: ISSUER, audience, algorithms: ['HS256'] };
      return (await jwtVerify<T>(token, key, options)).payload;
    } catch {
      return null;
    }
  };

  return {
    async verify(token) {
      const claims = await read<{ email?: string; role?: string }>(token, 'authenticated');
      if (claims?.role !== 'authenticated' || !claims.sub) return null;
      return isAllowedEmail(claims.email) ? { id: claims.sub, email: claims.email! } : null;
    },
    issue: ({ id, user }) =>
      sign(
        { sub: user.id, email: user.email, role: 'authenticated', session_id: id },
        'authenticated',
        SESSION_SECONDS,
      ),
    sessionOf: (token) => decodeJwt<{ session_id: string }>(token).session_id,
    issueAttempt: (attempt) => sign({ ...attempt }, 'google', ATTEMPT_SECONDS),
    async readAttempt(token) {
      const claims = await read<Attempt>(token, 'google');
      return claims && { state: claims.state, hashedNonce: claims.hashedNonce, next: claims.next };
    },
  };
}
