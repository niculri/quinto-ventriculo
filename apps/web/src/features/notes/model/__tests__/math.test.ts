// Tests how the formulas of an article are held as text, drawn, and read back from the page.
import { describe, expect, it } from 'vitest';
import { hasMath, holdMath, readableText } from '../math';
import type { MathEngine } from '../math';

const engine: MathEngine = {
  drawMath: (tex, block) =>
    tex === 'pasos'
      ? '<div class="math-step"><span class="math-note">(<span class="katex"><span class="katex-html">r</span></span>)</span></div>'
      : `<span class="katex">${block ? 'B' : 'I'}</span>`,
  mathText: (tex) => `texto ${tex}`,
};

const inline = (tex: string) => `<span class="math-inline">${tex}</span>`;
const block = (tex: string) => `<div class="math-block">${tex}</div>`;

function fragment(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

describe('holdMath', () => {
  it('leaves the text first, with its LaTeX and its words kept, and then the drawing', () => {
    const root = fragment(`<p>Con ${inline('x')}, y${block('y')}</p>`);
    const draw = holdMath(root, engine);
    expect(root.textContent).toBe('Con texto x, ytexto y');
    draw();
    expect(root.textContent).toBe('Con I, yB');
    const [x, y] = root.querySelectorAll<HTMLElement>('[data-tex]');
    expect(x!.dataset).toMatchObject({ tex: 'x', text: 'texto x' });
    expect(x!.parentElement!.outerHTML).toMatch(/^<span class="math-whole">.*,<\/span>$/);
    expect(y!.className).toBe('math-block');
  });

  it('marks what does not fit beside a figure: the steps and a long formula on its own line', () => {
    const long = 'x'.repeat(40);
    const root = fragment(`${block('pasos')}${block(long)}${inline(long)}`);
    holdMath(root, engine)();
    const classes = [...root.querySelectorAll('[data-tex]')].map((e) => e.className);
    expect(classes).toEqual(['math-block math-steps', 'math-block math-long', 'math-inline']);
    expect(root.querySelector('.math-note')!.innerHTML).toMatch(/^<span class="math-whole">\(/);
  });

  it('an article says whether it has any', () => {
    expect(hasMath(`<p>${inline('x')}</p>`)).toBe(true);
    expect(hasMath(block('x'))).toBe(true);
    expect(hasMath('<p>Sin fórmulas</p>')).toBe(false);
  });
});

it('one that cannot be drawn stays as its LaTeX, and the others are drawn', () => {
  const root = fragment(`<p>${inline('mala')} y ${inline('x')}</p>`);
  const strict: MathEngine = {
    ...engine,
    mathText: (tex) => {
      if (tex === 'mala') throw new Error('no');
      return tex;
    },
  };
  holdMath(root, strict)();
  expect(root.textContent).toBe('mala y I');
});

it('a heading or a caption is read with its formulas as text, and the page keeps its drawing', () => {
  const root = fragment(`<h2>La ley ${inline('x')}</h2>`);
  holdMath(root, engine)();
  expect(readableText(root.querySelector('h2')!)).toBe('La ley texto x');
  expect(root.querySelector('.katex')).not.toBeNull();
});
