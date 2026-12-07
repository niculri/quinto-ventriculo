// Tests of the browser-side sanitizing of a test's texts and SVG figures, and the golden test with the shared HTML corpus
// (packages/html/test) as recorded.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import DOMPurify from 'dompurify';
import { describe, expect, it, vi } from 'vitest';
import { cleanSvg, cleanText } from '../html';

describe('the texts and figures of a test, sanitized again in the browser', () => {
  it('a text keeps only bold, italics, superscripts, subscripts and line breaks', () => {
    expect(cleanText('<b>a</b> <i>b</i> x<sup>2</sup> y<sub>1</sub><br>z')).toBe(
      '<b>a</b> <i>b</i> x<sup>2</sup> y<sub>1</sub><br>z',
    );
    expect(cleanText('<img src=x onerror="alert(1)"><a href="javascript:alert(2)">l</a>')).toBe(
      'l',
    );
  });

  it('an SVG keeps its drawing and its colors of the page', () => {
    const svg =
      '<svg viewBox="0 0 10 10" role="img" aria-label="Gel"><rect width="2" height="2" fill="var(--g1)"></rect><text x="1" y="2">5′</text></svg>';
    expect(cleanSvg(svg)).toBe(svg);
  });

  it('an SVG loses scripts, events, links, foreign content and styles', () => {
    const out = cleanSvg(
      '<svg onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><rect width="1"></rect></a>' +
        '<foreignObject><img src="x" onerror="alert(4)"></foreignObject><style>@import url(//x/y.css)</style>' +
        '<use href="//x/s.svg#a"></use><image href="//x/p.png"></image><set attributeName="href" to="javascript:alert(5)"></set></svg>',
    );
    expect(out).not.toMatch(
      /onload|onerror|script|javascript|href|foreignObject|style|@import|image|<use|<set|<a/i,
    );
    expect(out).toContain('<rect width="1"></rect>');
  });

  it('nor references to other documents in its paint, also written with CSS escapes', () => {
    const out = cleanSvg(
      '<svg><rect width="1" fill="url(https://x/y.svg#p)"></rect><rect width="2" stroke="u\\72 l(//x/z.svg#p)"></rect>' +
        '<rect width="3" fill="&#117;rl(/w.svg#p)"></rect></svg>',
    );
    expect(out).toBe(
      '<svg><rect width="1"></rect><rect width="2"></rect><rect width="3"></rect></svg>',
    );
  });
});

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const corpus = read(
  join(import.meta.dirname, '../../../../../../../packages/html/test/corpus.json'),
) as {
  html: { id: string; html: string }[];
};
const each = (f: (html: string) => string) =>
  Object.fromEntries(corpus.html.map((c) => [c.id, f(c.html)]));

it("a test's texts and SVG figures sanitized again in the browser give what they gave", () => {
  expect({ text: each(cleanText), svg: each(cleanSvg) }).toEqual(
    read(join(import.meta.dirname, 'sanitizeGolden.json')),
  );
});

describe('the cache of what was cleaned', () => {
  it('a text is cleaned once, until more than 5000 others start the cache over', () => {
    const sanitize = vi.spyOn(DOMPurify, 'sanitize');
    cleanText('<b>una vez</b>');
    cleanText('<b>una vez</b>');
    expect(sanitize).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5001; i++) cleanText(`otra ${i}`);
    sanitize.mockClear();
    cleanText('<b>una vez</b>');
    expect(sanitize).toHaveBeenCalledTimes(1);
    sanitize.mockRestore();
  });

  it('an SVG that DOMPurify cannot give back as a fragment is left empty', () => {
    const sanitize = vi.spyOn(DOMPurify, 'sanitize').mockReturnValue(null as never);
    expect(cleanSvg('<svg data-sin-fragmento="1"></svg>')).toBe('');
    sanitize.mockRestore();
  });
});
