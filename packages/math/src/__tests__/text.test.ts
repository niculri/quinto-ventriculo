// Tests the plain text of a formula: what the search, the index and an image's `alt` read.
import { describe, expect, it } from 'vitest';
import { mathText } from '../text';

describe('mathText', () => {
  it.each([
    ['P=P_0+\\rho g h', 'P = P₀ + ρgh'],
    ['-x+(-y)', '−x + (−y)'],
    ['x^2+x^{n-1}+x^{ab c}', 'x² + xⁿ⁻¹ + x^abc'],
    ['\\rho_{Hg}+Q_{\\text{rama}}', 'ρ_Hg + Q_rama'],
    ['v_1^2', 'v₁²'],
    ["f'(x)", 'f′(x)'],
    ['\\frac{a}{b}+\\frac{a+b}{2c}', 'a/b + (a + b)/(2c)'],
    ['\\sqrt{x}+\\sqrt{a+b}+\\sqrt[3]{x}', '√x + √(a + b) + ³√x'],
    ['\\int_0^H P\\,dA', '∫₀^H P dA'],
    ['\\sum_{i=1}^{n} i', '∑ᵢ₌₁ⁿ i'],
    ['\\sum\\limits_{i=1}^{n} i', '∑ᵢ₌₁ⁿ i'],
    ['\\lim_{x\\to a} f', 'lim_(x → a) f'],
    ['\\vec{E}+\\bar{x}+\\hat{\\imath}', 'E⃗ + x̄ + î'],
    ['\\overline{ab}', 'ab'],
    ['2\\frac{1}{3}', '2 1/3'],
    ['x=-\\frac{1}{2}', 'x = −1/2'],
    ['(\\frac{a}{b})^2', '(a/b)²'],
    ['\\sqrt{x}^2', '(√x)²'],
    ['e^{-t/\\tau}+t_{1/2}', 'e^(−t/τ) + t_(1/2)'],
    ['\\binom{5}{2}', '(5 sobre 2)'],
    ['(5, 1)', '(5, 1)'],
    ['25^\\circ\\text{C}', '25 °C'],
    ['E=mc^2\\tag{1}', 'E = mc² (1)'],
    ['\\overset{!}{a}', 'a^!'],
    ['a<b', 'a < b'],
    ['1{,}5\\un{m/s}', '1,5 m/s'],
    ['a=b\\qquad c=d', 'a = b c = d'],
    ['\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}', '(1 2; 3 4)'],
    ['a\\phantom{b}c', 'ac'],
    ['\\underset{a}{b}', 'bₐ'],
    ['\\ce{2 H2 + O2 ->[calor] 2 H2O}', '2 H₂ + O₂ →(calor) 2 H₂O'],
    ['\\ce{A -> B}', 'A → B'],
  ])('%s', (tex, text) => {
    expect(mathText(tex)).toBe(text);
  });

  it('a calculation with a step that cannot stand alone is read whole', () => {
    expect(mathText('\\begin{aligned}\\gdef\\mio{2}a&=b&&\\mio\\end{aligned}')).toBe('a = b 2');
  });

  it('a calculation is read step by step, each with its explanation', () => {
    expect(
      mathText(
        '\\begin{aligned}a&=b=c && \\text{(con $r_1$)}\\\\ \\intertext{Después:} &=d\\end{aligned}',
      ),
    ).toBe('a = b = c (con r₁); Después: = d');
  });
});
