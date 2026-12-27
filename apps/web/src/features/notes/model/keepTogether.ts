// Keeps a short formula in one line with the punctuation that touches it: a browser may break a line at any side of
// what KaTeX draws, and a «)» or a comma would start the next one.

/** «P = P₀ + ρgh» stays whole; a longer one may break after its signs, as KaTeX does. */
const WHOLE_LETTERS = 22;
const OPENING = /[([¿¡«“"]+$/;
const CLOSING = /^[)\].,;:!?»”"%]+/;

/** Takes what `pattern` finds out of the text beside a formula. */
function take(node: Node | null, pattern: RegExp): string {
  if (!(node instanceof Text)) return '';
  const found = pattern.exec(node.data)?.[0] ?? '';
  node.data = node.data.replace(pattern, '');
  return found;
}

export function keepTogether(formula: Element, letters: number) {
  if (letters > WHOLE_LETTERS) return;
  const line = document.createElement('span');
  line.className = 'math-whole';
  const before = take(formula.previousSibling, OPENING);
  const after = take(formula.nextSibling, CLOSING);
  formula.replaceWith(line);
  line.append(before, formula, after);
}
