// E2e tests of the draft in the admin mode, on the phone too: a note only the draft has says «Borrador», and one that is
// published, with changes in the draft, says nothing. It changes no setting, so both projects can share the server.
import { expect, test } from './test';
import type { Locator } from '@playwright/test';
import { ADMIN_MODE_PORT, demoState } from './accepted';
import { setAdminMode, signIn, tagGeometry } from './helpers';

const NOT_FOUND = 'Esta página no aparece ni en el Netter';
const NEW_NOTE = '/semesters/2/courses/biologia-celular/notes/12-regulacion-del-borrador';
const CHANGED_NOTE = '/semesters/2/courses/biologia-celular/notes/11-traduccion';

test.use({
  baseURL: `http://localhost:${ADMIN_MODE_PORT}`,
  storageState: demoState(ADMIN_MODE_PORT),
});

/** Where it is on the page, not on the screen. */
const place = (e: Locator) =>
  e.evaluate((x) => {
    const b = x.getBoundingClientRect();
    return [
      b.x,
      b.y + ((document.getElementById('page-scroller')?.scrollTop ?? 0) + window.scrollY),
      b.width,
      b.height,
    ].map(Math.round);
  });

test('a note that is only in the draft says «Borrador»; one published with changes says nothing', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(NEW_NOTE);
  await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
  await setAdminMode(page, true);
  const title = page.getByRole('main').getByRole('heading', { level: 1 });
  await expect(title).toContainText('Regulación');
  await expect(page.locator('[data-admin-tag]')).toHaveText('Borrador');
  // Only the draft's marks: another test may leave a semester hidden, with its own mark in the menu.
  const drafts = page
    .getByRole('navigation', { name: 'Menú del sitio' })
    .locator('[data-admin-mark]', { hasText: 'Borrador' });
  if (!isMobile) await expect(drafts).toHaveCount(1);
  const tagged = (await place(title))[1];

  await page.goto(CHANGED_NOTE);
  await expect(title).toContainText('Traducción');
  // Not on the page, and in the menu only on the note that is new; the title is where it is under a tag.
  await expect(page.getByRole('main').locator('[data-admin-tag], [data-admin-mark]')).toHaveCount(
    0,
  );
  if (!isMobile) await expect(drafts).toHaveCount(1);
  // The title is where it is under a tag, on a page whose route takes one line as the tagged one does (on a phone, the
  // route of a note is longer than a line, and the course's is not).
  if (isMobile) await page.goto('/semesters/2/courses/biologia-celular');
  await expect(title).toBeVisible();
  expect((await place(title))[1]).toBe(tagged);

  await page.goto('/semesters/2/courses/biologia-celular/assessments/certamen-2/notes');
  await expect(page.getByRole('main').locator('[data-admin-mark]')).toHaveText('Borrador');
  await setAdminMode(page, false);
  await expect(page.getByRole('main').getByText('Regulación')).toHaveCount(0);
  await page.goto(NEW_NOTE);
  await expect(page.getByRole('heading', { level: 1, name: NOT_FOUND })).toBeVisible();
});

test('the tag is on the row of the breadcrumbs: to the right, centered with them, cutting the route and never covering it', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(NEW_NOTE);
  await setAdminMode(page, true);
  await expect(page.locator('[data-admin-tag]')).toHaveText('Borrador');
  const g = await tagGeometry(page);
  expect(Math.abs(g.tag.right - g.row.right)).toBeLessThanOrEqual(1);
  const first = g.crumbs[0]!;
  expect(Math.abs((g.tag.y + g.tag.bottom) / 2 - (first.y + first.bottom) / 2)).toBeLessThanOrEqual(
    1,
  );
  expect(g.tag.y - g.bar.bottom).toBeGreaterThanOrEqual(16);
  // Every crumb is on that one row and ends before the tag begins.
  for (const c of g.crumbs) {
    expect(c.bottom - c.y).toBeLessThanOrEqual(24);
    expect(c.right).toBeLessThanOrEqual(g.tag.x);
  }
  expect(g.route.right).toBeLessThanOrEqual(g.tag.x);
  expect(g.sideScroll).toBeLessThanOrEqual(0);
  // A phone has not room for the whole route and the tag: the middle of the route is a «…», only the page's own name is
  // cut (the title below says it whole), and the tag stays whole.
  if (isMobile) {
    expect(g.seen).toEqual(['Inicio', '…', 'Apuntes', expect.stringContaining('Regulación')]);
    expect(g.cutLabels).toEqual([expect.stringContaining('Regulación')]);
  }
});
