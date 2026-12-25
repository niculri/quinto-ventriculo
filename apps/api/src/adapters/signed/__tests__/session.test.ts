// The site's own tokens: only those signed here, for what they were signed, and of an address of the site.
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '@qv/schema/http';
import { signedSessions } from '../session';

const SECRET = 'only-for-the-tests-0123456789abcdef';
const ID = '00000000-0000-4000-8000-0000000000b1';
const user = (email: string) => ({ id: ID, email }) as SessionUser;
const sessions = signedSessions(SECRET);

describe('signedSessions', () => {
  it('reads what it signed', async () => {
    const token = await sessions.issue({ id: ID, user: user('ana@ug.uchile.cl') });
    expect(await sessions.verify(token)).toEqual({ id: ID, email: 'ana@ug.uchile.cl' });
    expect(sessions.sessionOf(token)).toBe(ID);
  });

  it('refuses the rest', async () => {
    const email = 'ana@ug.uchile.cl';
    const signed = (claims: object) =>
      new SignJWT({ email, ...claims })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('quinto-ventriculo')
        .setAudience('authenticated')
        .sign(new TextEncoder().encode(SECRET));
    const bad = [
      'x',
      await signedSessions(`${SECRET}-other`).issue({ id: ID, user: user(email) }),
      await sessions.issue({ id: ID, user: user('ana@gmail.com') }),
      await sessions.issueAttempt({ state: 's', hashedNonce: 'n', next: '/' }),
      await signed({ role: 'service_role', sub: ID }),
      await signed({ role: 'authenticated' }),
    ];
    for (const token of bad) expect(await sessions.verify(token)).toBeNull();
    const session = await sessions.issue({ id: ID, user: user(email) });
    expect(await sessions.readAttempt(session)).toBeNull();
  });

  it('needs a long secret', () => {
    expect(() => signedSessions('short')).toThrow('32 characters');
  });
});
