// Tests the notices after a failed sign-in: only known codes show their text, and which code a Supabase error is.
import { ACCOUNT_REFUSED_CODE, ALLOWED_DOMAIN } from '@qv/schema';
import { describe, expect, it } from 'vitest';
import {
  DOMAIN_NOTICE,
  GOOGLE_NOTICE,
  noticeCodeForError,
  noticeForError,
  noticeText,
  noticeTitle,
  REFUSED_NOTICE,
} from '../notices';

describe('noticeCodeForError', () => {
  it.each([
    [`No puede entrar (${ACCOUNT_REFUSED_CODE})`, 'refused'],
    [`Escribe a alguien@${ALLOWED_DOMAIN} (${ACCOUNT_REFUSED_CODE.toUpperCase()})`, 'refused'],
    ['El Quinto Ventrículo está en prueba: por ahora solo entran cuentas invitadas.', 'refused'],
    [`Solo cuentas @${ALLOWED_DOMAIN.toUpperCase()}`, 'domain'],
    ['Something went wrong with Google', 'google'],
  ])('«%s» → %s', (description, code) => {
    expect(noticeCodeForError(description)).toBe(code);
  });
});

describe('noticeText and noticeTitle', () => {
  it('a known code shows its text; an unknown one, Google’s, never the code itself; none, nothing', () => {
    expect(noticeText('domain')).toBe(DOMAIN_NOTICE);
    expect(noticeText('refused')).toBe(REFUSED_NOTICE);
    expect(noticeText('invite')).toBe(GOOGLE_NOTICE);
    expect(noticeText('<script>')).toBe(GOOGLE_NOTICE);
    expect(noticeText('toString')).toBe(GOOGLE_NOTICE);
    expect(noticeText(null)).toBeNull();
    expect(noticeText('')).toBeNull();
  });

  it('only a deletion has its own title', () => {
    expect(noticeTitle('deletion')).not.toBe(noticeTitle('domain'));
    expect(noticeTitle('domain')).toBe(noticeTitle(null));
  });
});

describe('noticeForError', () => {
  it('says the refusals of the users database by their meaning, and anything else as Google', () => {
    expect(
      noticeForError(
        `Tu cuenta no puede entrar a El Quinto Ventrículo. Escribe a contacto@quintoventriculo.cl. (${ACCOUNT_REFUSED_CODE})`,
      ),
    ).toBe(REFUSED_NOTICE);
    expect(noticeForError('El Quinto Ventrículo es solo para cuentas @ug.uchile.cl.')).toBe(
      DOMAIN_NOTICE,
    );
    expect(noticeForError('Nonces mismatch')).toBe(GOOGLE_NOTICE);
  });
});
