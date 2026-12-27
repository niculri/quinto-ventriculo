// Tests what goes in one line with a short formula.
import { describe, expect, it } from 'vitest';
import { keepTogether } from '../keepTogether';

function around(before: string, after: string, letters = 5) {
  const p = document.createElement('p');
  p.innerHTML = `${before}<b>x</b>${after}`;
  keepTogether(p.querySelector('b')!, letters);
  return p.innerHTML;
}

describe('keepTogether', () => {
  it('the punctuation that touches a formula goes in its line; the words do not', () => {
    expect(around('la altura (', '), que')).toBe(
      'la altura <span class="math-whole">(<b>x</b>),</span> que',
    );
    expect(around('con ', ' metros')).toBe('con <span class="math-whole"><b>x</b></span> metros');
  });

  it('a formula alone, or beside another element, is only kept whole', () => {
    expect(around('', '')).toBe('<span class="math-whole"><b>x</b></span>');
    expect(around('<i>(</i>', '<i>)</i>')).toBe(
      '<i>(</i><span class="math-whole"><b>x</b></span><i>)</i>',
    );
  });

  it('a long one may break, so it stays as it was', () => {
    expect(around('(', ')', 23)).toBe('(<b>x</b>)');
  });
});
