// Google's sign-in: the address of the redirect and the check of the ID token that comes back, by either way.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTVerifyGetKey } from 'jose';
import type { GoogleIdentity } from '../../ports/signIn';

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const KEYS = 'https://www.googleapis.com/oauth2/v3/certs';

const text = (v: unknown) => (typeof v === 'string' && v ? v : null);

export function googleIdentity(
  clientId: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(KEYS)),
): GoogleIdentity {
  return {
    redirect(returnTo, state, hashedNonce) {
      const query = new URLSearchParams({
        client_id: clientId,
        redirect_uri: returnTo,
        // The ID token itself, posted: nothing to exchange, so there is no secret of Google's to keep.
        response_type: 'id_token',
        response_mode: 'form_post',
        scope: 'openid email profile',
        // Without `hd`: invited @uchile.cl teachers come too; who enters is decided by the users' database.
        prompt: 'select_account',
        state,
        nonce: hashedNonce,
      });
      return `${AUTHORIZE}?${query.toString()}`;
    },
    async verify(idToken, hashedNonce) {
      try {
        const { payload } = await jwtVerify(idToken, keys, {
          issuer: ['https://accounts.google.com', 'accounts.google.com'],
          audience: clientId,
          algorithms: ['RS256'],
          clockTolerance: 30,
          requiredClaims: ['exp', 'sub'],
        });
        const email = text(payload.email);
        if (payload.nonce !== hashedNonce || payload.email_verified !== true || !email) return null;
        return {
          sub: payload.sub!,
          email: email.trim().toLowerCase(),
          name: text(payload.name),
          picture: text(payload.picture),
        };
      } catch (e) {
        console.error('google sign-in:', String(e));
        return null;
      }
    },
  };
}
