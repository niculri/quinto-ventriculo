// Tests the formulas of the Markdown: where they are read, what they leave in the note and what is an error.
import { describe, expect, it } from 'vitest';
import { convertNote } from '../convert';

const convert = (md: string) =>
  convertNote(md, () => ({ key: 'k/a.png', width: 800, height: 600 }));
const html = (md: string) => {
  const r = convert(md);
  expect(r.errors).toEqual([]);
  return r.html;
};

describe('the formulas of a note', () => {
  it('in a line: its LaTeX, escaped and with its decimal commas, untouched by the Markdown', () => {
    expect(html('Con $a_1*b*c<1,5$ y **$x$**.')).toBe(
      '<p>Con <span class="math-inline">a_1*b*c&lt;1{,}5</span> y <strong><span class="math-inline">x</span></strong>.</p>\n',
    );
  });

  it('on its own line, in one or several, also right after a paragraph', () => {
    const block = '<div class="math-block">x^2</div>';
    expect(html('$$x^2$$')).toContain(block);
    expect(html('Entonces:\n$$\nx^2\n$$\nsigue')).toBe(
      `<p>Entonces:</p>\n${block}\n<p>sigue</p>\n`,
    );
    expect(html('- uno\n  $$x^2$$')).toContain(`<li>uno${block}`);
    expect(html('> [!ojo] Mira\n> $$\n> x^2\n> $$')).toContain(`${block}\n</aside>`);
  });

  it('in a table, a heading and a caption; the index, the search and the alt text read it as text', () => {
    const r = convert(
      '## La ley $P=P_0$\n\n| a |\n|---|\n| $x_1$ |\n\n$$\\frac{a}{b}$$\n\n![Con $x^2$](a.png)',
    );
    expect(r.errors).toEqual([]);
    expect(r.toc).toEqual([{ anchor: 'la-ley-p-p', title: 'La ley P = P₀', level: 2 }]);
    expect(r.html).toContain('<td><span class="math-inline">x_1</span></td>');
    expect(r.html).toContain('alt="Con x²"');
    expect(r.html).toContain('<figcaption>Con <span class="math-inline">x^2</span></figcaption>');
    expect(r.sections.at(-1)!.text).toBe('a x₁ a/b Con x²');
  });

  it('inside a link, where the Markdown reads it twice, it is counted once', () => {
    expect(html('[la ley $x^2$](#ley)')).toContain(
      'la ley <span class="math-inline">x^2</span></a>',
    );
    expect(convert('[cuesta $5](#ley)').errors).toHaveLength(1);
  });

  it('a dollar sign is written with a backslash, and code keeps its own', () => {
    expect(html('Cuesta \\$5 y `$x$`.')).toBe('<p>Cuesta $5 y <code>$x$</code>.</p>\n');
    expect(html('    $$x$$')).toContain('<pre><code>$$x$$');
  });

  it.each([
    ['a lone sign', 'Cuesta $5 y ya'],
    ['two prices', 'Entre $5 y $6'],
    ['a block that does not end', '$$\nx^2'],
    ['a block that ends after a blank line', '$$\nx\n\n$$'],
    ['a block that ends out of its list item', '- $$x\n- y$$'],
    ['a block in the middle of a line', 'Con $$x$$ aquí'],
  ])('%s is an error that shows where', (_, md) => {
    expect(convert(md).errors[0]).toMatch(/^Un «\$» que no abre ni cierra una fórmula/);
  });

  it('a formula that cannot be drawn is an error with its LaTeX, and stays as code', () => {
    const r = convert('Con $\\foo$:\n\n$$\\href{https://example.com}{x}$$');
    expect(r.errors).toHaveLength(2);
    const [block, inline] = r.errors;
    expect(inline).toContain('Fórmula que no se puede dibujar: «\\foo»');
    expect(block).toContain('\\href no se permite en una fórmula');
    expect(r.html).toContain('<code>\\foo</code>');
    expect(r.html).not.toContain('math-');
  });

  it('an empty one is an error', () => {
    expect(convert('$$ $$').errors[0]).toContain('está vacía');
  });

  it('a source line may have one', () => {
    expect(html('*(Fuente $x$)*')).toBe(
      '<p class="source">(Fuente <span class="math-inline">x</span>)</p>\n',
    );
  });

  it('one inside raw HTML is an error: nobody would draw it', () => {
    expect(convert('Un <span class="math-inline">\\foo</span>').errors).toHaveLength(1);
    expect(convert('Un <b>dato</b>\n\n<!-- cuesta $5 -->').errors).toEqual([]);
    expect(convert('<div>$x$</div>').errors).toEqual([
      'Fórmula o «$» dentro de HTML, que no se lee: «<div>$x$</div>»',
    ]);
  });

  it('a calculation that does not come in steps is a warning', () => {
    const aligned = (inside: string) => `$$\\begin{aligned}${inside}\\end{aligned}$$`;
    expect(convert(aligned('a&=b\\\\ &=c')).warnings).toEqual([]);
    const r = convert(aligned('a&=b&c&=d'));
    expect(r.errors).toEqual([]);
    expect(r.warnings[0]).toContain('Desarrollo que no se pudo separar en pasos');
  });
});
