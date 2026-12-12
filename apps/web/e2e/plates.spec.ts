// E2e tests of «Atlas anatomía» with the made-up plates of e2e/content: the search with its correction, synonyms and
// books in the URL, the viewer with its keys and switches, the zoom, the menu's entry and a frame that does not move.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const main = (page: Page) => page.getByRole('main');
const box = (page: Page) => main(page).getByRole('searchbox', { name: 'Buscar en las láminas' });
const cards = (page: Page) => main(page).getByRole('button', { name: /^Abrir la lámina/ });
const viewer = (page: Page) =>
  page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Rótulo anterior' }) });

/** Where the breadcrumbs and the title are, and how wide the page is: the same on every page. */
async function frame(page: Page, isMobile: boolean) {
  const crumbs = main(page).getByRole('navigation', { name: 'Ruta' });
  await expect(crumbs.getByRole('listitem').first()).toHaveText('Inicio');
  const a = (await crumbs.boundingBox())!;
  const b = (await main(page).getByRole('heading', { level: 1 }).boundingBox())!;
  const width = await main(page).evaluate((m) => m.getBoundingClientRect().width);
  return (isMobile ? [a.x, a.y, width] : [a.x, a.y, b.x, b.y, width]).map(Math.round);
}

test('the search: the correction, «as typed», the books and the URL, with the frame in place', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto('/search');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Buscar' })).toBeVisible();
  const search = await frame(page, isMobile);

  await page.goto('/plates');
  await expect(main(page).getByRole('heading', { level: 1, name: 'Atlas anatomía' })).toBeVisible();
  expect(await frame(page, isMobile)).toEqual(search);
  await expect(main(page)).toContainText('todas las láminas que nombran lo que buscas');
  const title = await main(page).getByRole('heading', { level: 1 }).boundingBox();

  await box(page).fill('nervio frenco');
  await expect(page).toHaveURL(/\/plates\?q=nervio\+frenco$/);
  const correction = main(page).getByTestId('plate-correction');
  await expect(correction).toContainText('Mostrando resultados de «nervio frénico»');
  await expect(cards(page)).toHaveCount(3);
  await expect(main(page)).toContainText('3 láminas nombran «nervio frénico»');
  expect(await main(page).getByRole('heading', { level: 1 }).boundingBox()).toEqual(title);
  await expect(
    main(page).getByRole('button', { name: /^Atlas de prueba: 1 lámina$/ }),
  ).toBeVisible();

  await correction.getByRole('button', { name: 'nervio frenco' }).click();
  await expect(page).toHaveURL(/literal=1/);
  await expect(correction).toContainText('«nervio frenco», tal como lo escribiste');
  await expect(main(page)).toContainText('Ninguna lámina nombra «nervio frenco».');
  await correction.getByRole('button', { name: 'nervio frénico' }).click();
  await expect(box(page)).toHaveValue('nervio frénico');
  await expect(page).not.toHaveURL(/literal/);
  await expect(cards(page)).toHaveCount(3);

  const esquemas = main(page).getByRole('button', { name: /^Esquemas: 2 láminas$/ });
  await esquemas.click();
  await expect(esquemas).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/book=esquemas/);
  await expect(cards(page)).toHaveCount(2);
  await page.reload();
  await expect(box(page)).toHaveValue('nervio frénico');
  await expect(cards(page)).toHaveCount(2);
  await expect(esquemas).toHaveAttribute('aria-pressed', 'true');
});

test('the synonyms and the meanings of an acronym under the box', async ({ page }) => {
  await signIn(page);
  await page.goto('/plates?q=teres+major');
  const line = main(page).getByTestId('plate-synonyms');
  await expect(line).toHaveText('Resultados de «teres major» y sus sinónimos: redondo mayor.');
  await expect(cards(page)).toHaveCount(2);
  await box(page).fill('vc');
  await expect(line).toHaveText('«vc» se busca como vena cava o vertebra cervical.');
  await expect(main(page).getByText('Ninguna lámina nombra')).toHaveCount(0);
});

test('the viewer: «1 de N», arrows, D and N remembered, a label the page does not draw, the zoom with its highlight button and Esc', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/plates?q=musculo');
  const card = main(page).getByRole('button', {
    name: 'Abrir la lámina «Hombro, vista posterior»',
  });
  await card.click();
  const dialog = viewer(page);
  await expect(dialog.getByRole('heading', { name: 'Hombro, vista posterior' })).toBeVisible();
  await expect(dialog.getByText('1 de 2')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('2 de 2')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Músculo redondo mayor' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('1 de 2')).toBeVisible();
  await dialog.getByRole('button', { name: 'Rótulo anterior' }).click();
  await expect(dialog.getByText('2 de 2')).toBeVisible();

  // «Músculo redondo mayor» is not drawn on the page: the viewer writes it.
  const stage = dialog.getByRole('button', { name: 'Acercar la lámina' });
  await expect(stage.locator('svg text', { hasText: 'Músculo redondo mayor' })).toHaveCount(1);
  const names = dialog.getByRole('switch', { name: 'Mostrar nombres agregados' });
  const highlight = dialog.getByRole('switch', { name: 'Mostrar destacados' });
  await page.keyboard.press('n');
  await expect(names).not.toBeChecked();
  await expect(stage.locator('svg text')).toHaveCount(0);
  await page.keyboard.press('n');
  await page.keyboard.press('d');
  await expect(highlight).not.toBeChecked();
  await expect(names).toBeDisabled();
  await expect(stage.locator('svg')).toHaveCount(0);

  await stage.click();
  const zoom = page.getByRole('dialog').filter({ has: page.getByTestId('image-stage') });
  await expect(zoom.getByTestId('image-stage')).toBeVisible();
  await page.keyboard.press('d');
  await expect(zoom.locator('svg text', { hasText: 'Músculo redondo mayor' })).toHaveCount(1);
  // (without a keyboard, as on a phone, the bar's button does what D does)
  const toggle = zoom.getByRole('button', { name: 'Mostrar destacados' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(zoom.locator('svg text')).toHaveCount(0);
  await toggle.click();
  await expect(zoom.locator('svg text', { hasText: 'Músculo redondo mayor' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(zoom).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeFocused();

  await card.click();
  await page.keyboard.press('d');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(main(page).getByRole('switch', { name: 'Mostrar destacados' })).not.toBeChecked();
});

test('«Atlas anatomía» in the menu, under «Inicio»', async ({ page, isMobile }) => {
  await signIn(page);
  if (isMobile) await page.getByRole('button', { name: 'Abrir el menú' }).click();
  const menu = page.getByRole('navigation', { name: 'Menú del sitio' });
  const links = menu.getByRole('link');
  await expect(links.nth(0)).toHaveText('Inicio');
  await expect(links.nth(1)).toHaveText('Atlas anatomía');
  await links.nth(1).click();
  await expect(page).toHaveURL(/\/plates$/);
  await expect(main(page).getByRole('heading', { level: 1, name: 'Atlas anatomía' })).toBeVisible();
});

test('a search is kept as a usage event without its text, and so is the plate opened', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/plates');
  await box(page).fill('nervio frenco');
  await expect(cards(page)).toHaveCount(3);
  await cards(page).first().click();
  await expect(viewer(page)).toBeVisible();
  const kept = await page.evaluate(async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 300));
    return window.localStorage.getItem('qv-demo-activity') ?? '[]';
  });
  expect(kept).not.toContain('nervio');
  expect(kept).not.toContain('frenco');
  const events = JSON.parse(kept) as { kind: string; books?: string[]; results?: number }[];
  expect(events).toContainEqual(
    expect.objectContaining({ kind: 'atlas_search', books: [], results: 3 }),
  );
  expect(events).toContainEqual(expect.objectContaining({ kind: 'plate_open' }));
});
