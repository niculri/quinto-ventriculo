// Draws a formula as HTML with KaTeX, with its MathML for screen readers. One that cannot be drawn throws.
import katex from 'katex';
import 'katex/contrib/mhchem';
import { katexOptions } from './katexOptions';
import { splitSteps } from './steps';
import type { Piece, Step } from './steps';

/** KaTeX may break a line after any `\cdot`: not after the one of «2 · 10⁻³». */
const wholeNumbers = (tex: string) => tex.replace(/(\d\s*)\\cdot(\s*10\^)/g, '$1\\cdot\\nobreak$2');

const inline = (tex: string) => katex.renderToString(wholeNumbers(tex), katexOptions());
/** At the size of a formula on its own line, without KaTeX's own block around it. */
const large = (tex: string) => inline(`\\displaystyle ${tex}`);

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const pieces = (list: Piece[]) =>
  list.map((p) => ('text' in p ? escapeHtml(p.text) : inline(p.tex))).join('');

function drawStep({ left, parts, note }: Step): string {
  if (!parts.length && !left) return `<div class="math-between">${pieces(note)}</div>`;
  // The empty group gives a sign the space it has between two sides, and no line ends right after an «=».
  const chain = parts
    .map((p) => `{}${p.replace(/^(=|\\approx(?![a-zA-Z]))/, '$1\\nobreak ')}`)
    .map((p) => `<span class="math-part">${large(p)}</span>`)
    .join('');
  return (
    `<div class="math-step"><span class="math-left">${left ? large(left) : ''}</span>` +
    `<span class="math-chain">${chain}</span>` +
    `${note.length ? `<span class="math-note">${pieces(note)}</span>` : ''}</div>`
  );
}

function drawSteps(tex: string): string | null {
  try {
    return splitSteps(tex)?.map(drawStep).join('') ?? null;
  } catch {
    // A step that only makes sense inside its formula: it is drawn whole.
    return null;
  }
}

/** With `block`, a formula on its own line: a worked calculation comes as `.math-step` rows, the rest whole. */
export function drawMath(tex: string, block: boolean): string {
  if (!block) return inline(tex);
  return drawSteps(tex) ?? katex.renderToString(tex, katexOptions({ displayMode: true }));
}
