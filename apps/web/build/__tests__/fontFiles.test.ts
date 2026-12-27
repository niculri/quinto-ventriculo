// Tests that a font is never put inside the CSS, however small.
import { expect, it } from 'vitest';
import { fontsStayFiles } from '../fontFiles';

it('a font stays a file; the rest goes by its size', () => {
  for (const font of ['a/KaTeX_Size3-Regular.woff2', 'x.woff', 'x.ttf']) {
    expect(fontsStayFiles(font)).toBe(false);
  }
  expect(fontsStayFiles('icon.svg')).toBeUndefined();
});
