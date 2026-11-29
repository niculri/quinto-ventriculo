// The access domain, the contact address, the code of a refused account and the email check.

export const ALLOWED_DOMAIN = 'ug.uchile.cl';

export const CONTACT_EMAIL = 'contacto@quintoventriculo.cl';

/** In the sign-up hook's refusal of an @ug.uchile.cl account that cannot enter (not invited, or blocked). */
export const ACCOUNT_REFUSED_CODE = 'qv-account-refused';

/** Exactly the allowed domain, not a subdomain or a look-alike. */
export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at <= 0 || clean.indexOf('@') !== at) return false;
  return clean.slice(at + 1) === ALLOWED_DOMAIN;
}
