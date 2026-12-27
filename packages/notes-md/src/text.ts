// Text helpers for the notes' HTML: its plain text, slugs and attribute escaping.
import { notePlainText } from '@qv/html/note-text';
import { mathText } from '@qv/math';

const MATH_RE = /<(span|div) class="math-(?:inline|block)">([^<]*)<\/\1>/g;

/** What `escapeAttribute` and the sanitizer escape in a formula. */
const unescape = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

/** The text of a piece of the note, with its formulas readable («P₀ + ρgh») and not as LaTeX. */
export function plainText(html: string): string {
  return notePlainText(
    html.replace(MATH_RE, (_, tag: string, tex: string) => {
      const text = escapeAttribute(mathText(unescape(tex)));
      return tag === 'div' ? ` ${text} ` : text;
    }),
  );
}

/** «Núcleo celular: parte 1» → «nucleo-celular-parte-1». */
export function slugify(text: string, max = 64): string {
  const base = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.slice(0, max).replace(/-+$/, '') || 'section';
}

export function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
