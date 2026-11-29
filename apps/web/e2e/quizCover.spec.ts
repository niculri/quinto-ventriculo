// E2e test of a test's cover, with the synthetic test of packages/importer/test/fixtures/quizWeeks: 38 questions in two
// groups, each of week S1 (32) or S2 (6). How many, «Cuáles preguntas» and a week make the round.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const TEST_URL = '/semesters/2/courses/anatomia-2/tests/certamen-2/certamenes-de-prueba';

const option = (page: Page, name: RegExp) =>
  page.getByRole('list', { name: 'Alternativas' }).getByRole('button', { name });

async function choose(page: Page, list: string, value: string) {
  await page.getByRole('button', { name: new RegExp(`^${list}`) }).click();
  await page.getByRole('menuitemradio', { name: value }).click();
}

/** Answers the round to its end, wrong or right, and gives the id of each question it had. */
async function answerAll(page: Page, n: number, wrong: boolean): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const prompt = page.getByRole('heading', { level: 2, name: /Pregunta inventada/ });
    const id = /s0\d-[ab]\d\d/.exec((await prompt.textContent()) ?? '')![0];
    ids.push(id);
    await expect(page.getByRole('region', { name: 'Pregunta' })).toContainText(
      id.startsWith('s01') ? 'S1 · Semana inventada' : 'S2 · Otra semana inventada',
    );
    await option(page, wrong ? /La segunda/ : /La primera/).click();
    await page.getByRole('button', { name: i === n - 1 ? 'Ver resultado' : 'Siguiente' }).click();
  }
  return ids;
}

test('20 of «Las que no he respondido» of one week: a round of 20 of that week not seen before', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(TEST_URL);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('38 preguntas elegidas', { exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Semana' })).toContainText('32 preguntas');

  // A first round of 10 of week S1, all of them wrong.
  await choose(page, 'Preguntas por ronda', '10');
  await page.getByRole('switch', { name: 'S2 · Otra semana inventada' }).click();
  await expect(page.getByText('10 de 32 preguntas elegidas', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  const first = await answerAll(page, 10, true);
  expect(first.every((id) => id.startsWith('s01'))).toBe(true);
  await page.getByRole('button', { name: 'Volver al inicio' }).click();

  // The cover keeps what was chosen; now 20 of those never answered.
  await choose(page, 'Preguntas por ronda', '20');
  await choose(page, 'Cuáles preguntas', 'Las que no he respondido');
  await expect(page.getByText('20 de 22 preguntas elegidas', { exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Semana' })).toContainText('22 de 32 preguntas');
  await page.reload();
  await expect(page.getByText('20 de 22 preguntas elegidas', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.getByText('1 / 20')).toBeVisible();
  const second = await answerAll(page, 20, false);
  expect(new Set(second).size).toBe(20);
  expect(second.every((id) => id.startsWith('s01') && !first.includes(id))).toBe(true);

  // And the ones failed: the 10 of the first round.
  await page.getByRole('button', { name: 'Volver al inicio' }).click();
  await choose(page, 'Cuáles preguntas', 'Las que fallé alguna vez');
  await expect(page.getByText('10 preguntas elegidas', { exact: true })).toBeVisible();
});
