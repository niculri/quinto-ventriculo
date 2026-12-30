// The CSS values the sanitizers accept: one check for a card's inline style and another for an SVG presentation
// attribute. They accept different values (test/golden/css.json), so they stay two.

/**
 * A CSS value without anything that loads or runs something (url(), expression(), javascript:). The `s` flag
 * matters: without it a line break in the value hides whatever comes after it from the lookaheads.
 */
export const CARD_SAFE_VALUE =
  /^(?!.*(?:url|src|expression|image-set|image|element|paint)\s*\()(?!.*javascript:)[^<>"\\{};]*$/is;

export const STYLE_PROPERTIES = [
  'color',
  'background',
  'background-color',
  'font',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'font-variant',
  'text-align',
  'text-decoration',
  'text-transform',
  'text-indent',
  'letter-spacing',
  'line-height',
  'white-space',
  'vertical-align',
  'display',
  'visibility',
  'width',
  'height',
  'min-width',
  'min-height',
  'max-width',
  'max-height',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-style',
  'border-width',
  'border-radius',
  'border-collapse',
  'float',
  'clear',
  'opacity',
  'list-style',
  'list-style-type',
  'direction',
  'unicode-bidi',
];

/** No `url(`, `javascript:` or backslash: presentation attributes are read as CSS, where `u\72 l(` is `url(`. */
export const SVG_SAFE_VALUE =
  /^(?![\s\S]*javascript:)(?![\s\S]*url\s*\()(?![\s\S]*expression\s*\()(?![\s\S]*\\)/i;

const FORBIDDEN_SHEET_AT_RULE = /@(?:import|charset)\b[^;{}]*(?:;|\{[^}]*\})?/gi;
const FORBIDDEN_SHEET_DECL =
  /(?:^|[;{}])\s*[a-zA-Z_-][a-zA-Z0-9_-]*\s*:[^;{}]*(?:(?:url|src|expression|image-set|image|element|paint)\s*\(|javascript:|\\)[^;{}]*/gi;

/**
 * Strips `@import` and declarations with external URLs, CSS functions or backslash escapes from a note type's
 * stylesheet, matching `CARD_SAFE_VALUE` for inline styles. Comments inside declarations are collapsed only when
 * checking for obfuscated directives, preserving benign comments.
 */
export function sanitizeCardCss(css: string): string {
  const withoutDangerousComments = css.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
    /(?:url|src|expression|import|javascript:|\\)/i.test(comment) ? '' : comment,
  );
  return withoutDangerousComments
    .replace(FORBIDDEN_SHEET_AT_RULE, '')
    .replace(FORBIDDEN_SHEET_DECL, (match) => ('{};'.includes(match[0]!) ? match[0]! : ''));
}
