// A formula as plain text («P = P₀ + ρgh»), for the search, the index and an image's `alt`, read from KaTeX's MathML.
import katex from 'katex';
import 'katex/contrib/mhchem';
import { katexOptions } from './katexOptions';
import { splitSteps } from './steps';
import type { Piece } from './steps';

interface Element {
  tag: string;
  children: (Element | string)[];
}

function glyphs(from: string, to: string): Map<string, string> {
  const targets = Array.from(to);
  return new Map(Array.from(from, (c, i) => [c, targets[i]!]));
}

const RAISED = glyphs('0123456789+−=()ni', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ');
const LOWERED = glyphs('0123456789+−=()aehijklmnoprstuvx', '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ');
/** What goes over a letter, as the character that joins it. */
const ACCENTS = glyphs(
  '\u02c9\u203e^~\u02dc\u02d9\u00a8\u02ca\u02cb\u20d7\u2192',
  '\u0304\u0304\u0302\u0303\u0303\u0307\u0308\u0301\u0300\u20d7\u20d7',
);
const OPERATOR = /^[=≈≊≡≠<>≤≥∝+−±×·→⇒⇔⟹⟺⟶⇌∼]$/;
const ENTITIES = new Map([
  ['lt', '<'],
  ['gt', '>'],
  ['amp', '&'],
  ['quot', '"'],
  ['#x27', "'"],
]);

/** Two that read apart from the rest of their tag: a binomial is a fraction without its bar, and a list's comma. */
function tagOf(tag: string, attributes: string): string {
  if (attributes.includes('linethickness="0')) return 'binomial';
  return attributes.includes('separator="true"') ? 'separator' : tag;
}

/** KaTeX's MathML is well formed and has no comments, so a stack is enough to read it. */
function parse(xml: string): Element {
  const root: Element = { tag: 'root', children: [] };
  const open = [root];
  for (const [, closes, tag, attributes, empty, text] of xml.matchAll(
    /<(\/?)(\w+)((?:[^>]*[^/>])?)(\/?)>|([^<]+)/g,
  )) {
    const parent = open.at(-1)!;
    if (text !== undefined) {
      parent.children.push(
        text.replace(/&([\w#]+);/g, (match, name: string) => {
          const decoded = ENTITIES.get(name);
          /* v8 ignore next -- KaTeX only emits the five known entities */
          return decoded ?? match;
        }),
      );
    } else if (closes) {
      open.pop();
    } else {
      const element: Element = { tag: tagOf(tag!, attributes!), children: [] };
      parent.children.push(element);
      if (!empty) open.push(element);
    }
  }
  return root;
}

function script(text: string, glyph: Map<string, string>, mark: string): string {
  const letters = Array.from(text.replace(/\s/g, ''));
  // A word («rama») stays a word, which is what one would search.
  if (letters.every((c) => glyph.has(c)) && !/[a-z]{2}/.test(text))
    return letters.map((c) => glyph.get(c)).join('');
  return `${mark}${/[\s/+−=]/.test(text) ? `(${text})` : text}`;
}
const raised = (text: string) => {
  if (text === '∘') return '°';
  return /^′+$/.test(text) ? text : script(text.trim(), RAISED, '^');
};
const lowered = (text: string) => script(text.trim(), LOWERED, '_');

/** One letter or number, with its accent and its scripts: what needs no parentheses in a root or under a bar. */
const single = (text: string) => /^(?:[\d,]+|d?\p{L}\p{M}*[₀-ₜ⁰-ⁿ²³¹]*)$/u.test(text);
const enclosed = (text: string) => (single(text) ? text : `(${text})`);

function over(base: string, mark: string): string {
  if (OPERATOR.test(base.trim())) return mark ? ` ${base.trim()}(${mark}) ` : base;
  const accent = ACCENTS.get(mark);
  if (!accent) return `${base}${raised(mark)}`;
  return base.length === 1 ? `${base}${accent}`.normalize('NFC') : base;
}

/** A function («lim») has its space after it, which goes after what is under. */
const under = (base: string, low: string) =>
  `${base.trimEnd()}${lowered(low)}${/\s$/.test(base) ? ' ' : ''}`;

/** Side by side, with a space at each side of a sign that has something before it («a − b», but «−b»). */
function row(parts: string[]): string {
  return parts.reduce((line, part) => {
    const sign = part.trim();
    if (!OPERATOR.test(sign))
      return line + (/(?:^|[(=\s])[+−±]$/.test(line) ? part.trimStart() : part);
    if (/[^\s(=+−]\s*$/.test(line)) return `${line} ${sign} `;
    return `${line}${sign}${/[+−±]/.test(sign) ? '' : ' '}`;
  }, '');
}

const LAYOUTS: Record<string, (parts: string[]) => string> = {
  mfrac: ([top, bottom]) =>
    ` ${/[\s/]/.test(top!.trim()) ? `(${top!})` : top!}/${enclosed(bottom!.trim())} `,
  binomial: ([top, bottom]) => `${top!} sobre ${bottom!}`,
  separator: () => ', ',
  msqrt: (parts) => `√${enclosed(row(parts).trim())} `,
  mroot: ([base, index]) => `${raised(index!)}√${enclosed(base!.trim())} `,
  msub: ([base, low]) => under(base!, low!),
  munder: ([base, low]) => under(base!, low!),
  msup: ([base, high]) =>
    `${/[√/]/.test(base!) ? `(${base!.trim()})` : base!.trimEnd()}${raised(high!)}`,
  mover: ([base, high]) => over(base!, high!),
  msubsup: ([base, low, high]) =>
    `${base!.trimEnd()}${lowered(low!)}${raised(high!)}${/[∫∑∏]/.test(base!) ? ' ' : ''}`,
  munderover: ([base, low, high]) => `${base!}${lowered(low!)}${raised(high!)} `,
  mtable: (rows) => rows.join('; '),
  mtr: (cells) => cells.filter(Boolean).join(' '),
  mspace: () => ' ',
  mphantom: () => '',
};

function read(node: Element | string): string {
  if (typeof node === 'string')
    return node.replaceAll('ı', 'i').replaceAll('ȷ', 'j').replaceAll('⋅', '·');
  return (LAYOUTS[node.tag] ?? row)(node.children.map(read));
}

function formulaText(tex: string): string {
  const xml = katex.renderToString(tex, katexOptions({ output: 'mathml', displayMode: true }));
  // U+2061 is the invisible sign between a function and its argument.
  const math = xml.replace(/<annotation[\s\S]*<\/annotation>/, '').replace(/\u2061/g, ' ');
  return read(parse(math))
    .replace(/\s+/g, ' ')
    .replace(/ (?=[)\]},;:])/g, '')
    .replace(/([([{]) /g, '$1')
    .replace(/(\d)°(?=\p{L})/gu, '$1 °')
    .trim();
}

const pieceText = (p: Piece) => ('text' in p ? p.text : formulaText(p.tex));

function stepsText(tex: string): string | null {
  try {
    const steps = splitSteps(tex)?.map(({ left, parts, note }) =>
      [formulaText([left, ...parts].join('\\ ')), note.map(pieceText).join('')]
        .filter(Boolean)
        .join(' '),
    );
    return steps?.join('; ').replaceAll(':;', ':') ?? null;
  } catch {
    // A step that only makes sense inside its formula, as in `drawMath`.
    return null;
  }
}

export const mathText = (tex: string) => stepsText(tex) ?? formulaText(tex);
