// Notices the landing page shows after a failed or cancelled sign-in, by code, and the mapping from Supabase errors.
import { ACCOUNT_REFUSED_CODE, ALLOWED_DOMAIN } from '@qv/schema';
import { noticesStrings } from './strings/notices.strings';

export const DOMAIN_NOTICE = noticesStrings.notices.domain;
export const GOOGLE_NOTICE = noticesStrings.notices.google;
export const REFUSED_NOTICE = noticesStrings.notices.refused;

// Only codes go in the URL (`/?notice=<code>`): free text there would be shown as is on the site and could deceive.
const NOTICES = {
  domain: DOMAIN_NOTICE,
  refused: REFUSED_NOTICE,
  google: GOOGLE_NOTICE,
  deletion: noticesStrings.notices.deletion,
} as const;
export type NoticeCode = keyof typeof NOTICES;

export function noticeTitle(code: string | null): string {
  return code === 'deletion' ? noticesStrings.titles.deletion : noticesStrings.titles.failed;
}

export function noticeText(code: string | null): string | null {
  if (!code) return null;
  return Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : GOOGLE_NOTICE;
}

// The hook's refused account goes first, by its code: its message also names a domain (the contact's). A users
// database without the block list refuses with «invitadas» and no code: it is the same refusal.
export function noticeCodeForError(description: string): NoticeCode {
  const text = description.toLowerCase();
  if (text.includes(ACCOUNT_REFUSED_CODE) || text.includes('invitad')) return 'refused';
  return text.includes(ALLOWED_DOMAIN) ? 'domain' : 'google';
}

/** What to say when Supabase Auth refuses Google's ID token: the hook's refusals by their meaning, anything else as Google's. */
export function noticeForError(error: unknown): string {
  return NOTICES[noticeCodeForError(error instanceof Error ? error.message : String(error))];
}
