// E2e test of a test's statistics with the synthetic test of packages/importer/test/fixtures/quizWeeks (38 questions):
// first attempts with their minimums, nothing moves while it loads, and «Practicar estas» makes a round.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const TEST_URL = '/semesters/2/courses/anatomia-2/tests/certamen-2/certamenes-de-prueba';

async function watchShifts(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __shift: number };
    w.__shift = 0;
    new PerformanceObserver((list) => {
      const box = document.querySelector('main');
      for (const e of list.getEntries() as (PerformanceEntry & {
        value: number;
        sources: { node: Node | null }[];
      })[]) {
        if (!box || e.sources.some((x) => x.node && box.contains(x.node))) w.__shift += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: false });
  });
}

async function choose(page: Page, list: string, value: string) {
  await page.getByRole('button', { name: new RegExp(`^${list}`) }).click();
  await page.getByRole('menuitemradio', { name: value }).click();
}

/** Answers the round: the first `right` with the right one, the rest with the wrong one. */
async function answer(page: Page, n: number, right: number) {
  for (let i = 0; i < n; i++) {
    await page
      .getByRole('list', { name: 'Alternativas' })
      .getByRole('button', { name: i < right ? /La primera/ : /La segunda/ })
      .click();
    await page.getByRole('button', { name: i === n - 1 ? 'Ver resultado' : 'Siguiente' }).click();
  }
}

const listOf = (page: Page, heading: string) =>
  page.getByRole('heading', { name: heading }).locator('xpath=..').getByRole('listitem');

test('a round’s statistics: first attempts with their minimums, the ones missed and a round of them', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(TEST_URL);
  await choose(page, 'Preguntas por ronda', '10');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await answer(page, 10, 6);

  await page.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(page).toHaveURL(`${TEST_URL}/stats`);
  await page.reload();
  await watchShifts(page);
  const figures = page.getByRole('region', { name: 'Tus resultados' });
  await expect(figures).toContainText('Rondas terminadas1');
  await expect(figures).toContainText('Preguntas respondidas10');
  // From 10 first attempts, how many right, without a share.
  await expect(figures).toContainText('Buenas6 de 10');
  await expect(page.getByText('Preguntas vistas: 10 de 38')).toBeVisible();
  await expect(listOf(page, 'Las que más fallas')).toHaveCount(4);
  await expect(listOf(page, 'Tus rondas')).toHaveCount(1);
  await expect(listOf(page, 'Tus rondas')).toContainText('Ronda nueva · 10 preguntas');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBe(0);

  await page.getByRole('button', { name: 'Practicar estas 4' }).click();
  await expect(page).toHaveURL(TEST_URL);
  await expect(page.getByText('1 / 4')).toBeVisible();
  await answer(page, 4, 4);

  // The second round answers those again: first attempts stay as they were.
  await page.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(figures).toContainText('Rondas terminadas2');
  await expect(figures).toContainText('Buenas6 de 10');
  await page.getByRole('button', { name: 'Practicar las 28 que no has visto' }).click();
  await expect(page.getByText('1 / 28')).toBeVisible();
});
