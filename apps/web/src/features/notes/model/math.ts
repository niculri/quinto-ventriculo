// The formulas of an article: drawn into its HTML before the first paint, and read back from the page as text.
import { keepTogether } from './keepTogether';

/** What `@qv/math` does for an article; it loads only with one that has formulas. */
export interface MathEngine {
  drawMath: (tex: string, block: boolean) => string;
  mathText: (tex: string) => string;
}

/** The marks the importer leaves, with the LaTeX inside. */
const MATH = '.math-inline, .math-block';
/** Longer than this on its own line, a formula needs the whole column and does not fit beside a thumbnail. */
const BESIDE_LETTERS = 40;

export const hasMath = (html: string) => /class="math-(?:inline|block)"/.test(html);

/** Null for one that cannot be drawn: its LaTeX stays in its place, and the rest of the article is read. */
function draw(engine: MathEngine, tex: string, block: boolean) {
  try {
    return { html: engine.drawMath(tex, block), text: engine.mathText(tex) };
  } catch {
    return null;
  }
}

/**
 * Leaves each formula as its plain text, which takes about the room the drawn one will (the figures are placed by
 * the text beside them), and returns how to put the drawn ones in their place.
 */
export function holdMath(root: DocumentFragment, engine: MathEngine): () => void {
  const drawn = [...root.querySelectorAll<HTMLElement>(MATH)].flatMap((el) => {
    const tex = el.textContent;
    const block = el.matches('.math-block');
    const formula = draw(engine, tex, block);
    if (!formula) return [];
    const { html, text } = formula;
    el.dataset.tex = tex;
    el.dataset.text = text;
    el.textContent = text;
    if (html.includes('"math-step"')) el.classList.add('math-steps');
    else if (block && text.length > BESIDE_LETTERS) el.classList.add('math-long');
    return [{ el, html, block, letters: text.length }];
  });
  return () => {
    for (const { el, html, block, letters } of drawn) {
      el.innerHTML = html;
      if (!block) keepTogether(el, letters);
      // And the ones inside a step's explanation.
      for (const small of el.querySelectorAll('.math-note > .katex, .math-between > .katex')) {
        keepTogether(small, small.querySelector('.katex-html')!.textContent.length);
      }
    }
  };
}

/** The text of a heading or a caption, with its formulas as a person would type them («P₀ + ρgh»). */
export function readableText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  // What is drawn says each formula twice: the drawing and its MathML.
  for (const formula of copy.querySelectorAll<HTMLElement>('[data-text]')) {
    formula.replaceWith(formula.dataset.text!);
  }
  return copy.textContent;
}
