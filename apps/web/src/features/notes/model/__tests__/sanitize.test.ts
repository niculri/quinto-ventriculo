// Golden test of sanitizeInBrowser: the shared HTML corpus (packages/html/test) through the note sanitizing in the browser, as recorded.
import { expect, it } from 'vitest';
import { sanitizeInBrowser } from '../sanitize';
import corpus from '../../../../../../../packages/html/test/corpus.json';
import golden from './sanitizeGolden.json';

it("a note's HTML sanitized again in the browser gives what it gave", () => {
  const out = Object.fromEntries(corpus.html.map((c) => [c.id, sanitizeInBrowser(c.html)]));
  expect(out).toEqual(golden);
});
