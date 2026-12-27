// Tests how a worked calculation is split into its steps, and which shapes are left whole.
import { describe, expect, it } from 'vitest';
import { splitSteps } from '../steps';

const aligned = (inside: string) => `\\begin{aligned}${inside}\\end{aligned}`;

describe('splitSteps', () => {
  it('a step has its left side, each equality with its sign, and its explanation', () => {
    expect(splitSteps(aligned('a&=b+c=2\\approx3 && \\text{(sumamos)}\\\\ &=4'))).toEqual([
      { left: 'a', parts: ['=b+c', '=2', '\\approx3 '], note: [{ text: '(sumamos)' }] },
      { left: '', parts: ['=4'], note: [] },
    ]);
  });

  it('does not cut inside braces, a pair of large brackets or an inner environment', () => {
    const cases = '\\begin{cases}a&=1\\\\b&=2\\end{cases}';
    expect(splitSteps(aligned(`x&=\\sum_{i=1}^{n}i=\\left(a=b\\right)=${cases}`))).toEqual([
      { left: 'x', parts: ['=\\sum_{i=1}^{n}i', '=\\left(a=b\\right)', `=${cases}`], note: [] },
    ]);
  });

  it('another equation after a \\quad stays whole, with its distance', () => {
    expect(splitSteps(aligned('a&=b,\\qquad c=d=e\\quad'))![0]!.parts).toEqual([
      '=b,',
      '\\quad  c=d=e',
    ]);
  });

  it('a sign inside parentheses, bars or braces does not start an equality, nor one crossed out', () => {
    const parts = (chain: string) => splitSteps(aligned(`a&${chain}`))![0]!.parts;
    expect(parts('=P(X=1)+P(X=2)=3')).toEqual(['=P(X=1)+P(X=2)', '=3']);
    expect(parts('=|x=2|=\\{y=1\\}=[z=0]')).toEqual(['=|x=2|', '=\\{y=1\\}', '=[z=0]']);
    expect(parts('=b)=c')).toEqual(['=b)', '=c']);
    expect(parts('=v\\not= w')).toEqual(['=v\\not= w']);
    expect(parts('=n\\Rightarrow p=q')).toEqual(['=n\\Rightarrow p=q']);
  });

  it('a concentration that starts a row is not the height of the break before it', () => {
    expect(splitSteps(aligned('K&=2\\\\\n[Na^+]&=5'))![1]!.left).toBe('[Na^+]');
    expect(splitSteps(aligned('K&=2\\\\[Na^+]&=5'))![1]!.left).toBe('[Na^+]');
  });

  it('the words of an explanation follow LaTeX: a tie, a dash and a dollar sign', () => {
    const note = (text: string) => splitSteps(aligned(`a&=b&&\\text{${text}}`))![0]!.note;
    expect(note('1~m, 2--3')).toEqual([{ text: '1\u00a0m, 2–3' }]);
    expect(note('cuesta \\$5')).toEqual([{ tex: '\\text{cuesta \\$5}' }]);
    expect(note('sin $cerrar')).toEqual([{ tex: '\\text{sin $cerrar}' }]);
  });

  it('an explanation may mix words, formulas and commands', () => {
    const [step] = splitSteps(
      aligned('a&=b && \\text{(con $r=1{,}5$ y 2{,}5)} x^2 \\text{fin}\\text{\\textbf{ojo}}'),
    )!;
    expect(step!.note).toEqual([
      { text: '(con ' },
      { tex: 'r=1{,}5' },
      { text: ' y 2,5)' },
      { tex: ' x^2 ' },
      { text: 'fin' },
      { tex: '\\text{\\textbf{ojo}}' },
    ]);
  });

  it('a line of text goes between two steps, with or without a break after it', () => {
    const between = { left: '', parts: [], note: [{ text: 'Entonces ' }, { tex: 'x' }] };
    const last = { left: 'b', parts: ['=2'], note: [] };
    for (const after of ['', '\\\\']) {
      const steps = splitSteps(aligned(`a&=1\\\\ \\intertext{Entonces $x$}${after} b&=2`))!;
      expect(steps.slice(1)).toEqual([between, last]);
    }
  });

  it('the extra height of a break and the empty rows are dropped', () => {
    expect(splitSteps(aligned('a&=1\\\\[4pt] b&=2\\\\'))!.map((s) => s.left)).toEqual(['a', 'b']);
  });

  it('a row without its sign has only a left side', () => {
    expect(splitSteps(aligned('a+b'))).toEqual([{ left: 'a+b', parts: [], note: [] }]);
  });

  it('is null for what is not a calculation, or has more columns than one', () => {
    expect(splitSteps('a=b')).toBeNull();
    expect(splitSteps(aligned('a&=b&c&=d'))).toBeNull();
    expect(splitSteps(aligned('a&=b&&c&=d'))).toBeNull();
    expect(splitSteps(aligned('a&=b % nota\n'))).toBeNull();
    expect(splitSteps(aligned('a&=b\\tag{1}'))).toBeNull();
    expect(splitSteps(aligned('a&=5\\%'))).not.toBeNull();
  });
});
