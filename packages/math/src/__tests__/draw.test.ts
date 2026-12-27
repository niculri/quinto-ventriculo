// Tests the HTML of a formula: in a line, on its own line and as the steps of a calculation.
import { describe, expect, it } from 'vitest';
import { drawMath } from '../draw';

const count = (html: string, text: string) => html.split(text).length - 1;

describe('drawMath', () => {
  it('a formula in a line, and one on its own', () => {
    expect(drawMath('x^2', false)).toMatch(/^<span class="katex">/);
    expect(drawMath('x^2', true)).toMatch(/^<span class="katex-display">/);
    expect(drawMath('\\ce{2 H2 + O2 -> 2 H2O}', false)).toContain('<math');
  });

  it('a calculation comes as steps, with a line of text between them', () => {
    const html = drawMath(
      '\\begin{aligned}a&=b=c && \\text{(a < b)}\\\\ \\intertext{Con $x$:} &=d\\end{aligned}',
      true,
    );
    expect(count(html, '<div class="math-step">')).toBe(2);
    expect(count(html, '<span class="math-part">')).toBe(3);
    expect(html).toContain('<span class="math-note">(a &lt; b)</span>');
    expect(html).toContain('<div class="math-between">Con <span class="katex">');
    expect(html).toContain('<span class="math-left"></span>');
  });

  it('in a line, or with a step that cannot stand alone, a calculation is drawn whole', () => {
    expect(drawMath('\\begin{aligned}a&=b\\end{aligned}', false)).toMatch(/^<span class="katex">/);
    const open = '\\begin{aligned}a&=\\bigl(b\\\\ &=\\limits\\end{aligned}';
    expect(() => drawMath(open, true)).toThrow('KaTeX parse error');
    expect(drawMath('\\begin{aligned}a&=b&c&=d\\end{aligned}', true)).toMatch(
      /^<span class="katex-display">/,
    );
  });

  it('a step that starts with another sign keeps its space, and its command whole', () => {
    const html = drawMath('\\begin{aligned}a&\\approxeq b\\\\ c&\\le d\\end{aligned}', true);
    expect(html).toContain('≊');
    expect(html).toContain('≤');
    expect(count(html, '<mrow></mrow>')).toBeGreaterThanOrEqual(2);
  });

  it('a line does not end after the point of a power of ten', () => {
    const bases = (tex: string) => count(drawMath(tex, false), 'class="katex-base"');
    expect(bases('1{,}5\\cdot10^{3}')).toBe(1);
    expect(bases('a\\cdot b')).toBe(2);
  });
});
