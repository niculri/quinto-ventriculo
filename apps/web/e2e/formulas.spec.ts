// E2e tests of an article with formulas: KaTeX and its letters come only with one, everything fits its column on a phone
// and on a computer, and a wide one scrolls inside its own box.
import { expect, test } from './test';
import { expectNoViolationsInBothThemes } from './a11y';
import { signIn } from './helpers';

const FORMULAS = '/dev/reading?formulas';

test('an article without formulas asks for nothing of KaTeX', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (/katex/i.test(r.url())) asked.push(r.url());
  });
  await signIn(page);
  await page.goto('/dev/reading');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(asked).toEqual([]);
  await page.goto(FORMULAS);
  await expect(page.locator('.note-body .katex').first()).toBeVisible();
  expect(asked.length).toBeGreaterThan(0);
});

test('the formulas appear drawn with their own letters, and none leaves its column', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(FORMULAS);
  await expect(page.locator('.note-body .katex').first()).toBeVisible();
  expect(
    await page.evaluate(() =>
      ['400 16px KaTeX_Main', 'italic 400 16px KaTeX_Math'].every((f) => document.fonts.check(f)),
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  const wide = page.locator('.math-long').first();
  if (isMobile) {
    await expect(wide).toHaveAttribute('aria-label', /^Fórmula \d+$/);
    await expect(wide).toHaveAttribute('tabindex', '0');
  } else {
    await expect(wide).not.toHaveAttribute('tabindex');
  }

  // Beside its step on a computer; under it on a phone.
  const steps = page.locator('.math-steps');
  const chain = (await steps.locator('.math-chain').first().boundingBox())!;
  const note = (await steps.locator('.math-note').first().boundingBox())!;
  if (isMobile) expect(note.y).toBeGreaterThanOrEqual(chain.y + chain.height);
  else expect(note.x).toBeGreaterThanOrEqual(chain.x + chain.width);
  expect(await steps.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
});

test('axe finds nothing in the formulas, in either theme', async ({ page }) => {
  await signIn(page);
  await page.goto(FORMULAS);
  await expect(page.locator('.note-body .katex').first()).toBeVisible();
  await expectNoViolationsInBothThemes(page, FORMULAS);
});

test('copying gives their LaTeX, also with the whole page selected', async ({ page }) => {
  await signIn(page);
  await page.goto(FORMULAS);
  await expect(page.locator('.note-body .katex').first()).toBeVisible();
  const copied = (selector: string) =>
    page.evaluate((s) => {
      document.getSelection()!.selectAllChildren(document.querySelector(s)!);
      const event = new ClipboardEvent('copy', {
        clipboardData: new DataTransfer(),
        bubbles: true,
        cancelable: true,
      });
      document.body.dispatchEvent(event);
      return event.clipboardData!.getData('text/plain');
    }, selector);
  expect(await copied('.note-body h2')).toBe('1. La ley $P=P_0+\\rho g h$');
  const whole = await copied('body');
  expect(whole).toContain('Fórmulas de prueba');
  expect(whole).toContain('$$P=\\frac{F}{A}$$');
});
