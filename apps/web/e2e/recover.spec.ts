// E2e tests of public/recover.js: a page whose main file is gone comes back by itself, and if it cannot, says so.
import { expect, test } from './test';

const MAIN = /\/(src\/main\.tsx|assets\/index[.-][^/]*\.js)(\?.*)?$/;

test('a page whose main file is gone loads again by itself, once', async ({ page }) => {
  await page.route(MAIN, (route) => route.fulfill({ status: 404 }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No se pudo cargar la página' })).toHaveCount(0);
});

test('still gone, it says so with a button, which brings the page once the file is back', async ({
  page,
}) => {
  await page.route(MAIN, (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('No se pudo cargar la página');
  await page.unroute(MAIN);
  await notice.getByRole('button', { name: 'Recargar' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
