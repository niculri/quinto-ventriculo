// E2e test of the nested corners: a rounded box inside another rounded box takes the outer radius minus the distance
// between both, so the two corners share a center. A bigger inner radius draws a «double» corner.
import type { Page } from '@playwright/test';
import { expect, test } from './test';
import { signIn } from './helpers';

const PAGES = [
  '/home',
  '/semesters/2/courses/biologia-celular',
  '/semesters/2/courses/biologia-celular/assessments/certamen-2/notes',
  '/semesters/2/courses/biologia-celular/notes/11-traduccion',
  '/semesters/2/courses/biologia-celular/tests/certamen-2/preguntas-de-practica',
  '/settings/anki',
  '/semesters/2/courses/anatomia-2/assessments/certamen-2/gymkana',
];

/** Every visible rounded element whose top-left corner sits inside a rounded ancestor's corner, too round for it. */
function doubleCorners(page: Page) {
  return page.evaluate(() => {
    const px = (v: string) => Number.parseFloat(v) || 0;
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const r = px(getComputedStyle(el).borderTopLeftRadius);
      const box = el.getBoundingClientRect();
      if (r < 3 || box.width < 24 || box.height < 16 || r >= box.height / 2 - 1) continue;
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        const s = getComputedStyle(up);
        const outer = px(s.borderTopLeftRadius);
        if (outer < 3) continue;
        const o = up.getBoundingClientRect();
        const dx = box.left - o.left;
        const dy = box.top - o.top;
        if (dx < 0 || dy < 0 || dx > outer || dy > outer) break;
        const ideal = Math.max(0, outer - Math.min(dx, dy));
        if (r > ideal + 2)
          found.push(
            `${el.tagName.toLowerCase()}.${el.className} ${r}px in ${outer}px at ${Math.min(dx, dy)}px`,
          );
        break;
      }
    }
    return found;
  });
}

test('no rounded box inside another is rounder than the outer corner allows', async ({ page }) => {
  await signIn(page);
  for (const path of PAGES) {
    await page.goto(path);
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    expect(await doubleCorners(page), path).toEqual([]);
  }
});
