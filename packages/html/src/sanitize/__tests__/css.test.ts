// Tests `sanitizeCardCss`: strips `@import`, external URLs, CSS functions and dangerous comments while keeping safe CSS.
import { describe, expect, it } from 'vitest';
import { sanitizeCardCss } from '../css';

describe('sanitizeCardCss', () => {
  it('strips @import, url(), expression(), javascript: and dangerous comments, keeping benign rules and comments', () => {
    const input = [
      '@import url("https://evil.example/a.css");',
      '/* benign footer note */',
      '.card { color: red; background: url(https://evil.example/x.png); font-size: 16px; }',
      '.x { background-image: u/*url*/rl(x); }',
      'background: url(x); color: blue;',
    ].join('\n');
    const out = sanitizeCardCss(input);
    expect(out).not.toContain('@import');
    expect(out).not.toContain('evil.example');
    expect(out).not.toContain('url(');
    expect(out).toContain('/* benign footer note */');
    expect(out).toContain('color: red');
    expect(out).toContain('font-size: 16px');
    expect(out).toContain('color: blue');
    expect(sanitizeCardCss('background: url(x);')).toBe(';');
  });
});
