// What a selection with formulas gives, for a report and for the clipboard: their LaTeX, always whole.

/** The formula a point of the page is inside of. */
const formulaAt = (node: Node) =>
  (node instanceof Element ? node : node.parentElement)?.closest('[data-tex]');

/** The range with both its ends out of the formulas they cut. */
export function wholeFormulas(range: Range): Range {
  const whole = range.cloneRange();
  const first = formulaAt(range.startContainer);
  const last = formulaAt(range.endContainer);
  if (first) whole.setStartBefore(first);
  // A triple click ends at the very beginning of the next block, without taking anything of it.
  if (last && last !== first && !takesFrom(range, last)) whole.setEndBefore(last);
  else if (last) whole.setEndAfter(last);
  return whole;
}

function takesFrom(range: Range, formula: Element): boolean {
  const inside = range.cloneRange();
  inside.setStart(formula, 0);
  return inside.toString() !== '';
}

/** A formula as one writes it in an article: `$…$`, or `$$…$$` on its own line. */
function latex(el: HTMLElement): string {
  const tex = el.dataset.tex!;
  return el.matches('.math-block') ? `$$${tex}$$\n` : `$${tex}$`;
}

/** What a range takes, with its formulas as LaTeX, or null when it has none. */
function withLatex(range: Range): DocumentFragment | null {
  const copy = wholeFormulas(range).cloneContents();
  const formulas = copy.querySelectorAll<HTMLElement>('[data-tex]');
  if (!formulas.length) return null;
  for (const el of formulas) el.replaceWith(latex(el));
  return copy;
}

/** The text of a range with formulas, each block in its own line; null when it has none. */
export function mathQuote(range: Range): string | null {
  const copy = withLatex(range);
  if (!copy) return null;
  for (const block of copy.querySelectorAll('p, li, h2, h3, h4, td, th, figcaption')) {
    block.append('\n');
  }
  return copy.textContent;
}

/** What to copy of a selection with formulas, with its format and without it; null leaves the copy to the browser. */
export function mathToCopy(range: Range): { html: string; text: string } | null {
  const copy = withLatex(range);
  if (!copy) return null;
  // On the page for a moment, out of sight: only there does the browser tell the lines and the cells of its text.
  const sheet = document.createElement('div');
  sheet.style.cssText = 'position:fixed;left:-200vw;width:100vw;white-space:pre-line';
  sheet.setAttribute('aria-hidden', 'true');
  sheet.append(copy);
  document.body.append(sheet);
  const copied = { html: sheet.innerHTML, text: sheet.innerText.trim() };
  sheet.remove();
  return copied;
}
