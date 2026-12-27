// Tests what a selection with formulas gives: their LaTeX, whole, and only of the ones it takes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mathQuote, mathToCopy, wholeFormulas } from '../mathSelection';

const inline = (tex: string) =>
  `<span class="math-inline" data-tex="${tex}"><i>dibujo ${tex}</i></span>`;
const block = (tex: string) =>
  `<div class="math-block" data-tex="${tex}"><i>dibujo ${tex}</i></div>`;

function range(start: Node, from: number, end: Node, to: number) {
  const r = document.createRange();
  r.setStart(start, from);
  r.setEnd(end, to);
  return r;
}

const at = (selector: string) => document.querySelector(selector)!;
const drawn = (selector: string) => at(`${selector} i`).firstChild!;

beforeEach(() => {
  // jsdom lays nothing out, so it has no `innerText`.
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent;
    },
  });
});

afterEach(() => {
  document.body.innerHTML = '';
  delete (HTMLElement.prototype as { innerText?: unknown }).innerText;
});

describe('mathQuote', () => {
  it('gives each formula as LaTeX, and each block in its own line', () => {
    document.body.innerHTML = `<p id="a">Con ${inline('x')} y</p>${block('y')}<p id="b">fin</p>`;
    expect(mathQuote(range(at('#a').firstChild!, 0, at('#b').firstChild!, 3))).toBe(
      'Con $x$ y\n$$y$$\nfin\n',
    );
  });

  it('a part of a formula, at either end or within one, gives it whole', () => {
    document.body.innerHTML = `<p>${inline('x')} y ${inline('z')}</p>`;
    const [x, z] = [...document.querySelectorAll('i')].map((e) => e.firstChild!);
    expect(mathQuote(range(x!, 3, z!, 2))).toBe('$x$ y $z$');
    expect(mathQuote(range(x!, 1, x!, 2))).toBe('$x$');
  });

  it('is null without formulas, also when a triple click ends where the next one starts', () => {
    document.body.innerHTML = `<p id="a">Con palabras</p>${block('y')}`;
    const words = at('#a').firstChild!;
    expect(mathQuote(range(words, 0, words, 3))).toBeNull();
    expect(mathQuote(range(words, 0, at('.math-block'), 0))).toBeNull();
    expect(mathQuote(range(words, 0, drawn('.math-block'), 3))).toBe('Con palabras\n$$y$$\n');
  });
});

it('wholeFormulas leaves the range it was given as it was', () => {
  document.body.innerHTML = `<p>${inline('x')}</p>`;
  const part = range(drawn('p'), 1, drawn('p'), 2);
  const whole = wholeFormulas(part);
  expect([whole.startContainer, whole.startOffset, whole.endOffset]).toEqual([at('p'), 0, 1]);
  expect(part.startOffset).toBe(1);
  const page = range(document, 0, document, 1);
  expect(wholeFormulas(page).endOffset).toBe(1);
});

describe('mathToCopy', () => {
  it('gives the text and its format, and leaves nothing on the page', () => {
    document.body.innerHTML = `<p>Con <b>${inline('x')}</b></p>`;
    const before = document.body.innerHTML;
    expect(mathToCopy(range(document.body, 0, document.body, 1))).toEqual({
      text: 'Con $x$',
      html: expect.stringContaining('<p>Con <b>$x$</b></p>') as string,
    });
    expect(document.body.innerHTML).toBe(before);
  });

  it('is null without formulas', () => {
    document.body.innerHTML = '<p>Nada</p>';
    expect(mathToCopy(range(document.body, 0, document.body, 1))).toBeNull();
  });
});
