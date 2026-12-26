// E2e tests of «La carrera» with a curriculum published (a server of its own): the account menu's way in, statuses,
// saving, «Tus ramos», details, the bands' buttons, the full width, the knot, axe, loading and the list.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { CURRICULUM_PORT, PORT, demoState } from './accepted';
import { expectNoViolationsInBothThemes as axe } from './a11y';
import { signIn } from './helpers';

test.use({
  baseURL: `http://localhost:${CURRICULUM_PORT}`,
  storageState: demoState(CURRICULUM_PORT),
});

const map = (page: Page) => page.getByRole('region', { name: 'Malla de la carrera' });
const square = (page: Page, name: string, status: string) =>
  map(page).getByRole('button', { name: `${name}: ${status}. Toca para cambiar` });
const wide = (page: Page) => page.viewportSize()!.width >= 1280;

async function openCareer(page: Page) {
  await signIn(page);
  await page.goto('/courses');
  await expect(map(page)).toBeVisible();
}

test('the account menu takes to «La carrera», right under «Opciones»', async ({ page }) => {
  await signIn(page);
  await page.goto('/home');
  await page.getByRole('button', { name: /tu cuenta$/i }).click();
  await expect(page.getByRole('menuitem', { name: 'La carrera' })).toBeVisible();
  const items = (await page.getByRole('menuitem').allTextContents()).map((t) => t.trim());
  expect(items.indexOf('La carrera')).toBe(items.indexOf('Opciones') + 1);
  await page.getByRole('menuitem', { name: 'La carrera' }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(map(page)).toBeVisible();
});

test('each course says its status; a touch saves it, and it stays after reloading and in «Tus ramos»', async ({
  page,
}) => {
  await openCareer(page);
  await expect(
    map(page).getByRole('button', {
      name: 'Anatomía I, 1.er semestre, E2E11 · 6 créditos. cursando',
    }),
  ).toBeVisible();
  await expect(
    map(page).getByRole('button', {
      name: 'Biología celular, 2.º semestre, E2E21 · 6 créditos. Aún no lo puedes tomar',
    }),
  ).toBeVisible();

  await square(page, 'Física', 'nuevo').click();
  await square(page, 'Física', 'cursando').click();
  await expect(page.getByRole('status').filter({ hasText: 'Física: pasado.' })).toBeVisible();
  await expect(square(page, 'Física', 'pasado')).toBeVisible();
  // A moment after the last touch the change is saved: reloading keeps it.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(square(page, 'Física', 'pasado')).toBeVisible();

  await page.goto('/settings/courses');
  await expect(page.getByRole('region', { name: 'Completados' }).getByText('Física')).toBeVisible();
});

test('the details: what it requires and opens, the link only of a course with material, and letting go', async ({
  page,
}) => {
  await openCareer(page);
  const open = async (name: string) => {
    if (wide(page)) {
      await map(page)
        .getByRole('button', { name: new RegExp(`^${name}, `) })
        .click();
      return page.getByRole('complementary', { name: 'Columna derecha' });
    }
    await map(page)
      .getByRole('button', { name: `Ver detalle de ${name}` })
      .click();
    return page.getByRole('dialog');
  };
  let details = await open('Física');
  await expect(details.getByText('Física', { exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: 'Fisiología' })).toBeVisible();
  await expect(details.getByRole('link', { name: 'Ver el ramo' })).toHaveCount(0);
  if (!wide(page)) await page.keyboard.press('Escape');

  details = await open('Biología celular');
  await expect(details.getByText('Química', { exact: false }).first()).toBeVisible();
  await expect(details.getByRole('link', { name: 'Ver el ramo' })).toHaveAttribute(
    'href',
    '/semesters/2/courses/biologia-celular',
  );
  if (!wide(page)) await page.keyboard.press('Escape');

  const card = map(page).getByRole('button', { name: /^Biología celular, / });
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await map(page).click({ position: { x: 4, y: 4 } });
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(card).toHaveAttribute('aria-pressed', 'false');
});

test('the details keep their height when the status of the course changes', async ({ page }) => {
  await openCareer(page);
  let details;
  if (wide(page)) {
    await map(page)
      .getByRole('button', { name: /^Biología celular, / })
      .click();
    details = page
      .getByRole('complementary', { name: 'Columna derecha' })
      .locator('div.rounded-xl');
  } else {
    await map(page).getByRole('button', { name: 'Ver detalle de Biología celular' }).click();
    details = page.getByRole('dialog');
  }
  const status = details.getByRole('group', { name: 'Tu avance en este ramo' });
  await expect(details.getByText('Para tomarlo te falta')).toBeVisible();
  const height = async () => (await details.boundingBox())!.height;
  const before = await height();
  for (const to of ['Cursando', '✓ Pasado', 'Nuevo']) {
    await status.getByRole('button', { name: to }).click();
    await expect(status.getByRole('button', { name: to })).toHaveAttribute('aria-pressed', 'true');
    expect(await height()).toBe(before);
  }
});

test('reloading it, a neutral mark until the catalog says which page it is, and nothing moves', async ({
  page,
}) => {
  await signIn(page);
  // Counts the shifts from the moment the fonts are in (as the heat map's test does), until the map has its progress.
  await page.addInitScript(() => {
    const w = window as unknown as { shift_: number; from_: number };
    w.shift_ = 0;
    w.from_ = Number.POSITIVE_INFINITY;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        value: number;
        startTime: number;
        hadRecentInput: boolean;
      }[]) {
        if (!e.hadRecentInput && e.startTime > w.from_) w.shift_ += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const hold = async (pattern: string) => {
    let release = () => {};
    const released = new Promise<void>((r) => (release = r));
    await page.route(pattern, async (route) => {
      await released;
      await route.continue();
    });
    return release;
  };
  const releaseCatalog = await hold('**/api/catalog');
  const releaseCurriculum = await hold('**/api/curriculum');
  await page.goto('/courses');
  const loading = page.getByRole('status').filter({ hasText: 'Cargando…' });
  await expect(loading).toBeVisible();
  await page.waitForFunction(() =>
    ['Inter Variable', 'Source Serif 4 Variable'].every((family) =>
      [...document.fonts].some(
        (f) => f.family.replace(/["']/g, '') === family && f.status === 'loaded',
      ),
    ),
  );
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            (window as unknown as { from_: number }).from_ = performance.now();
            done();
          }),
        ),
      ),
  );
  releaseCatalog();
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Semestres' })).toHaveCount(0);
  releaseCurriculum();
  await expect(
    map(page).getByRole('button', { name: 'Marcar todo el 1.er semestre como pasado' }),
  ).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { shift_: number }).shift_)).toBe(0);
});

test('the internships meet in one knot, and the semester with material links its page', async ({
  page,
}) => {
  await openCareer(page);
  await expect(map(page).locator('[data-knot]')).toHaveCount(1);
  await expect(map(page).getByRole('link', { name: '2.º semestre' })).toHaveAttribute(
    'href',
    '/semesters/2',
  );
  await expect(map(page).getByRole('link', { name: '4.º semestre' })).toHaveCount(0);
});

test('the bands’ buttons show none, some or all of their courses, and touching a full one empties it', async ({
  page,
}) => {
  await openCareer(page);
  const first = map(page).getByRole('button', { name: 'Marcar todo el 1.er semestre como pasado' });
  const year = map(page).getByRole('button', { name: 'Marcar todo el Primer año como pasado' });
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await square(page, 'Química', 'nuevo').click();
  await square(page, 'Química', 'cursando').click();
  await expect(first).toHaveAttribute('aria-pressed', 'mixed');
  const width = (await first.boundingBox())!.width;
  await axe(page, 'los botones a medio camino');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(year).toHaveAttribute('aria-pressed', 'mixed');
  expect((await first.boundingBox())!.width).toBe(width);
  await axe(page, 'los botones llenos');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(square(page, 'Química', 'nuevo')).toBeVisible();
});

test('at full width the menus go, Escape lets go of the course and then leaves, and the page comes back as it was', async ({
  page,
}) => {
  await openCareer(page);
  // The line of the text above changes its height when the site's font comes.
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => scrollTo(0, 120));
  const before = { box: await map(page).boundingBox(), y: await page.evaluate(() => scrollY) };
  await page.getByRole('button', { name: 'Ver a lo ancho' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar la vista a lo ancho' })).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'La carrera' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Ruta' })).toHaveCount(0);
  const box = (await map(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(before.box!.width);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  const quimica = map(page).getByRole('button', { name: /^Química, / });
  await quimica.click();
  if (wide(page))
    await expect(page.getByRole('heading', { name: 'Necesitas antes' })).toBeVisible();
  await axe(page, 'la malla a lo ancho');
  await page.keyboard.press('Escape');
  await expect(quimica).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Cerrar la vista a lo ancho' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { level: 1, name: 'La carrera' })).toBeVisible();
  expect({ box: await map(page).boundingBox(), y: await page.evaluate(() => scrollY) }).toEqual(
    before,
  );
});

test('axe, in both themes', async ({ page }) => {
  await openCareer(page);
  await axe(page, 'la malla');
});

test('without a curriculum published, «La carrera» is the list of semesters, without asking for one', async ({
  browser,
}) => {
  const base = `http://localhost:${PORT}`;
  const context = await browser.newContext({ baseURL: base, storageState: demoState(PORT) });
  const page = await context.newPage();
  const asked: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/curriculum') asked.push(r.url());
  });
  await signIn(page);
  await page.goto('/courses');
  await expect(page.getByRole('region', { name: 'Semestres' })).toBeVisible();
  await expect(map(page)).toHaveCount(0);
  expect(asked).toEqual([]);
  await context.close();
});
