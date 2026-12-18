// The access domain, the site's address, the contact address, the code of a refused account and the email check.

export const ALLOWED_DOMAIN = 'ug.uchile.cl';

/** Temporary, for a few teachers: these enter only invited; opening the site to the domain is @ug.uchile.cl alone. */
const INVITE_ONLY_DOMAINS: readonly string[] = ['uchile.cl'];

/** Where search engines and shared links should point: the www address, not workers.dev. */
export const SITE_URL = 'https://www.quintoventriculo.cl';

export const CONTACT_EMAIL = 'contacto@quintoventriculo.cl';

/** In the sign-up hook's refusal of an @ug.uchile.cl account that cannot enter (not invited, or blocked). */
export const ACCOUNT_REFUSED_CODE = 'qv-account-refused';

/** Exactly an allowed domain, not a subdomain or a look-alike. */
export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at <= 0 || clean.indexOf('@') !== at) return false;
  const domain = clean.slice(at + 1);
  return domain === ALLOWED_DOMAIN || INVITE_ONLY_DOMAINS.includes(domain);
}
