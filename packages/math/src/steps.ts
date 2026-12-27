// Splits a worked calculation (`aligned`, with its explanations after `&&`) into steps that a phone can stack.

/** Text and formulas in turns: a step's explanation, or a line of text between two steps. */
export type Piece = { text: string } | { tex: string };

/** `left` is what goes before the «=», `parts` each equality, with its sign. A line of text has only its `note`. */
export interface Step {
  left: string;
  parts: string[];
  note: Piece[];
}

const ALIGNED = /^\s*\\begin\{aligned\}([\s\S]*)\\end\{aligned\}\s*$/;
/** What only makes sense in the whole formula: a comment, a number for the equation, a line across its rows. */
const WHOLE = /(?:^|[^\\])%|\\(?:tag|hline|notag|nonumber)(?![a-zA-Z])/;
/** The inside of a pair of braces, with up to two more pairs in it. */
const BRACED = String.raw`((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)`;
/** A line of text before a row, which goes on after it without `\\`. */
const INTERTEXT = new RegExp(String.raw`^\s*\\intertext\{${BRACED}\}([\s\S]*)$`);
const TEXT = new RegExp(String.raw`^\\text\{${BRACED}\}([\s\S]*)$`);
/** The extra height of a break, which goes right after it: `[Na^+]` in the next row is not one. */
const EXTRA_HEIGHT = /^\[\s*-?[\d.]+\s*(?:pt|em|ex|mu|cm|mm|in)\s*\]/;
const TOKEN = /\\(?:begin|end)\{[a-zA-Z*]+\}|\\[a-zA-Z]+|\\[\s\S]|[\s\S]/g;
const OPENS = /^(?:\{|\\left|\\begin\{.*)$/;
const CLOSES = /^(?:\}|\\right|\\end\{.*)$/;

/** Cuts `tex` before each token `cuts` accepts, outside braces, `\left…\right` and inner environments. */
function cutBefore(tex: string, cuts: (token: string) => boolean): string[] {
  const pieces = [''];
  let depth = 0;
  for (const [token] of tex.matchAll(TOKEN)) {
    if (CLOSES.test(token)) depth--;
    if (depth === 0 && cuts(token)) pieces.push('');
    pieces.push(`${pieces.pop()!}${token}`);
    if (OPENS.test(token)) depth++;
  }
  return pieces;
}

const splitAt = (tex: string, separator: string) =>
  cutBefore(tex, (t) => t === separator).map((p, i) => (i ? p.slice(separator.length) : p));

/** Whether a sign starts an equality: not in «P(X = 1)» nor «|x = 2|», crossed out, or after «a = b ⇒». */
function startsEquality(): (token: string) => boolean {
  let open = 0;
  let bar = false;
  let before = '';
  let follows = false;
  return (token) => {
    const starts =
      (token === '=' || token === '\\approx') && !open && !bar && !follows && before !== '\\not';
    if (/^(?:\(|\[|\\\{)$/.test(token)) open++;
    else if (/^(?:\)|\]|\\\})$/.test(token)) open = Math.max(0, open - 1);
    else if (token === '|') bar = !bar;
    else if (/^\\(?:(?:Long)?(?:left)?rightarrow|implies|iff)$/i.test(token)) follows = true;
    if (token.trim()) before = token;
    return starts;
  };
}

/** Each equality of a chain; after a `\quad` comes another equation, which stays whole and keeps its distance. */
function equalities(chain: string): string[] {
  const [first, ...others] = cutBefore(chain, (t) => t === '\\quad' || t === '\\qquad');
  return [
    ...cutBefore(first!, startsEquality()),
    ...others.map((o) => o.replace(/^\\q+uad/, '\\quad ')),
  ].filter((p) => p.replace('\\quad', '').trim());
}

const hasContent = (p: Piece) => ('text' in p ? p.text : p.tex.trim()) !== '';

/** The inside of a `\text{…}`: its words, and the formulas between `$`. */
function textPieces(text: string): Piece[] {
  const parts = text.split('$');
  // A `\$`, or one that does not close.
  if (text.includes('\\$') || parts.length % 2 === 0) return [{ tex: `\\text{${text}}` }];
  return parts
    .map((part, i): Piece => {
      if (i % 2) return { tex: part };
      if (part.includes('\\')) return { tex: `\\text{${part}}` };
      return { text: part.replaceAll('{,}', ',').replaceAll('~', '\u00a0').replaceAll('--', '–') };
    })
    .filter(hasContent);
}

function notePieces(note: string): Piece[] {
  return cutBefore(note, (t) => t === '\\text')
    .flatMap((piece): Piece[] => {
      const [, text, rest] = TEXT.exec(piece) ?? [];
      if (text === undefined) return [{ tex: piece }];
      return [...textPieces(text), { tex: rest! }];
    })
    .filter(hasContent);
}

function rowSteps(row: string): (Step | null)[] {
  const [, between, rest] = INTERTEXT.exec(row) ?? [];
  if (between !== undefined) {
    const line = { left: '', parts: [], note: textPieces(between) };
    return rest!.trim() ? [line, ...rowSteps(rest!)] : [line];
  }
  const [left, chain = '', gap = '', note = '', ...more] = splitAt(row, '&');
  if (more.length || gap.trim()) return [null];
  return [{ left: left!.trim(), parts: equalities(chain), note: notePieces(note) }];
}

/** The steps of an `aligned` formula, or null when it is not one (or has a shape that only KaTeX can lay out). */
export function splitSteps(tex: string): Step[] | null {
  const inside = ALIGNED.exec(tex)?.[1];
  if (inside === undefined || WHOLE.test(inside)) return null;
  const rows = splitAt(inside, '\\\\')
    .map((row, i) => (i ? row.replace(EXTRA_HEIGHT, '') : row))
    .filter((row) => row.trim());
  const steps = rows.flatMap(rowSteps);
  return steps.every((s) => s !== null) ? steps : null;
}
