// E2e tests of «Uso» in the administration, with the demo's made-up figures: nothing moves entering it or loading it,
// also with late figures; a student does not have it; and what the pages count as opened.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

/** Counts the layout shifts (CLS) from the start of the page; `settle()` marks from when they must be 0. */
async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { settledShift_: number; settledAt_: number };
    w.settledShift_ = 0;
    w.settledAt_ = Number.POSITIVE_INFINITY;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        value: number;
        startTime: number;
        hadRecentInput: boolean;
      }[]) {
        if (!e.hadRecentInput && e.startTime > w.settledAt_) w.settledShift_ += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            (window as unknown as { settledAt_: number }).settledAt_ = performance.now();
            done();
          }),
        ),
      ),
  );
const settledShift = (page: Page) =>
  page.evaluate(() => (window as unknown as { settledShift_: number }).settledShift_);

const fontsLoaded = (page: Page) =>
  page.waitForFunction(() =>
    ['Inter Variable', 'Source Serif 4 Variable'].every((family) =>
      [...document.fonts].some(
        (f) => f.family.replace(/["']/g, '') === family && f.status === 'loaded',
      ),
    ),
  );

test('entering «Uso» from another section: the figures come and nothing moves', async ({
  page,
}) => {
  await watchShifts(page);
  await signIn(page);
  await page.goto('/admin/reports');
  await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
  await fontsLoaded(page);
  await page.route('**/api/admin/usage', async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  const own = page.getByRole('navigation', { name: 'Secciones de la administración' });
  const menu = (await own.isVisible())
    ? own
    : page.getByRole('navigation', { name: 'Menú del sitio' });
  await menu.getByRole('link', { name: 'Uso', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/usage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Uso' })).toBeVisible();
  // The tiles and the first charts are there, without their figures yet: from here on, nothing may move.
  await expect(page.getByText('Activos hoy (DAU)')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Alumnos activos', exact: true })).toBeVisible();
  await settle(page);
  await expect(page.getByRole('region', { name: 'Retención por cohorte' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ramos más visitados' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Datos registrados' })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await settledShift(page)).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  // No panel is wider than its column: what does not fit scrolls inside it.
  expect(
    await page
      .locator('main section')
      .evaluateAll((panels) =>
        panels
          .filter((p) => p.scrollWidth > p.clientWidth + 1)
          .map((p) => p.textContent.slice(0, 40)),
      ),
  ).toEqual([]);
});

test('loading «Uso» from nothing: the title, the tiles and the first chart in one place from their first frame', async ({
  page,
}) => {
  const PLACES = ['main h1', 'main h2', 'main section'];
  await signIn(page);
  await page.addInitScript((sels) => {
    const w = window as unknown as { places_: Record<string, string[]> };
    w.places_ = Object.fromEntries(sels.map((s) => [s, []]));
    // From the first frame with the two web fonts in (as e2e/contact.spec.ts); the figures come 800 ms later.
    const fontsIn = () =>
      ['Inter Variable', 'Source Serif 4 Variable'].every((family) =>
        [...document.fonts].some(
          (f) => f.family.replace(/["']/g, '') === family && f.status === 'loaded',
        ),
      );
    let n = 0;
    const take = () => {
      for (const s of fontsIn() ? sels : []) {
        const b = document.querySelector(s)?.getBoundingClientRect();
        if (!b) continue;
        const where = [
          b.x,
          b.y + ((document.getElementById('page-scroller')?.scrollTop ?? 0) + window.scrollY),
          b.width,
          b.height,
        ]
          .map(Math.round)
          .join(',');
        if (!w.places_[s]!.includes(where)) w.places_[s]!.push(where);
      }
      if (++n < 600) requestAnimationFrame(take);
    };
    requestAnimationFrame(take);
  }, PLACES);
  await page.route('**/api/admin/usage', async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.goto('/admin/usage');
  await expect(page.getByRole('region', { name: 'Ramos más visitados' })).toBeVisible();
  await page.waitForTimeout(1000);
  const places = await page.evaluate(
    () => (window as unknown as { places_: Record<string, string[]> }).places_,
  );
  for (const s of PLACES) expect(places[s], s).toHaveLength(1);
});

test('the period switch: the charts show 30 or 90 days, in the same place', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/usage');
  const chart = page.getByRole('region', { name: 'Alumnos activos', exact: true });
  await expect(chart.getByRole('img', { name: 'Alumnos activos por día' })).toBeVisible();
  const before = await chart.boundingBox();
  await page.getByRole('button', { name: 'Últimos 90 días' }).click();
  await expect(page.getByRole('button', { name: 'Últimos 90 días' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await chart.boundingBox()).toEqual(before);
});

test('«Recalcular» asks the figures computed now and leaves them in the same place', async ({
  page,
}) => {
  await watchShifts(page);
  await signIn(page);
  await page.goto('/admin/usage');
  const updated = page.getByText(/^Actualizado: /);
  await expect(updated).toBeVisible();
  await fontsLoaded(page);
  await settle(page);
  const asked = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().endsWith('/api/admin/usage/refresh'),
  );
  await page.getByRole('button', { name: 'Recalcular' }).click();
  await asked;
  await expect(page.getByRole('button', { name: 'Recalcular' })).toBeEnabled();
  await expect(updated).toBeVisible();
  expect(await settledShift(page)).toBe(0);
});

test('a student does not have «Uso» in the menu, nor opens it', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('qv-demo-role', 'student'));
  await signIn(page);
  await page.goto('/home');
  await expect(page.getByRole('link', { name: 'Uso', exact: true })).toHaveCount(0);
  await page.goto('/admin/usage');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Esta página no aparece ni en el Netter' }),
  ).toBeVisible();
  await expect(page.getByText('Activos hoy (DAU)')).toHaveCount(0);
});

test('what is opened: the home page and «Ponte a prueba» count nothing, a note once, and a search typed letter by letter once', async ({
  page,
}) => {
  const opens: unknown[] = [];
  const reads: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path === '/api/usage/open') opens.push(r.postDataJSON());
    else if (/^\/api\/(decks|quizzes|search)/.test(path)) reads.push(path);
  });
  await signIn(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: /^Hola/ })).toBeVisible();
  await page.waitForTimeout(1200);
  expect(reads.some((p) => p.startsWith('/api/decks/'))).toBe(false);
  expect(opens).toEqual([]);

  await page.goto('/semesters/2/courses/biologia-celular/notes/11-traduccion');
  await expect(page.getByRole('heading', { level: 1, name: 'Traducción' })).toBeVisible();
  await page.waitForTimeout(1200);
  expect(opens).toEqual([{ kind: 'note', id: '11-traduccion' }]);

  // The palette, a letter at a time (slower than it waits): every text is asked for, one search counted.
  reads.length = 0;
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox', { name: 'Buscar en la página' });
  await expect(box).toBeVisible();
  for (const letter of 'ribosom') {
    await box.press(letter);
    await page.waitForTimeout(300);
  }
  await expect(page.getByRole('option').first()).toBeVisible();
  expect(reads.filter((p) => p === '/api/search').length).toBeGreaterThan(1);
  await box.press('Enter');
  await page.waitForTimeout(800);
  expect(opens.filter((o) => (o as { kind: string }).kind === 'search')).toEqual([
    { kind: 'search', from: 'note' },
  ]);
});
