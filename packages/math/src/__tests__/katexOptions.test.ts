// Tests what a formula may use: the site's colors, the units and nothing that opens a door to the page.
import { describe, expect, it } from 'vitest';
import { drawMath } from '../draw';

describe('what a formula may use', () => {
  it('the five colors are classes, which follow the theme', () => {
    const html = drawMath('\\rojo{a}\\azul{b}\\verde{c}\\naranjo{d}\\morado{e}', false);
    for (const color of ['red', 'blue', 'green', 'orange', 'purple']) {
      expect(html).toContain(`math-${color}`);
    }
  });

  it('a unit goes upright, after a thin space', () => {
    expect(drawMath('5\\un{kg}', false)).toContain('<mi mathvariant="normal">k</mi>');
  });

  it.each([
    ['a class of its own', '\\htmlClass{fixed}{x}'],
    ['a link', '\\href{https://example.com}{x}'],
    ['an image', '\\includegraphics{x.png}'],
    ['a style', '\\htmlStyle{color:red}{x}'],
    ['a fixed color', '\\textcolor{red}{x}'],
  ])('%s is an error', (_, tex) => {
    expect(() => drawMath(tex, false)).toThrow('no se permite en una fórmula');
  });

  it('an unknown command and a letter LaTeX cannot draw in a formula are errors', () => {
    expect(() => drawMath('\\foo', false)).toThrow('Undefined control sequence');
    expect(() => drawMath('ñ', false)).toThrow('unicodeTextInMathMode');
  });

  it('what a formula defines does not reach the next one', () => {
    drawMath('\\gdef\\mio{x}\\mio', false);
    expect(() => drawMath('\\mio', false)).toThrow('Undefined control sequence');
  });
});
