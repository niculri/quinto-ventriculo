// E2e test of essays (the synthetic test's «Preguntas nuevas»): kind, writing, reloading, rubric, score and results.
// With QV_ESSAY_CAPTURES=<folder>, it also saves screenshots of each moment.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const URL = '/semesters/2/courses/biologia-celular/tests/certamen-2/preguntas-de-practica/nuevas';
const CAPTURES = process.env.QV_ESSAY_CAPTURES;

async function capture(page: Page, name: string, project: string) {
  if (!CAPTURES) return;
  // The switches' transitions end first.
  await page.waitForTimeout(400);
  await page.evaluate(() =>
    ((s) => (s && getComputedStyle(s).overflowY === 'auto' ? s : window))(
      document.getElementById('page-scroller'),
    ).scrollTo(0, 0),
  );
  await page.screenshot({ path: `${CAPTURES}/qv-${project}-${name}.png`, fullPage: true });
}

test('an essay: written, reloaded halfway, its rubric marked, its score, and the wrong one again', async ({
  page,
}, info) => {
  const shot = (name: string) => capture(page, name, info.project.name);
  await signIn(page);
  await page.goto(URL);
  await expect(page.getByText('4 preguntas elegidas', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Tipo de pregunta/ }).click();
  await page.getByRole('menuitemradio', { name: 'Desarrollo' }).click();
  await expect(page.getByText('2 preguntas elegidas', { exact: true })).toBeVisible();
  const noTime = page.getByText('Las preguntas de desarrollo no llevan tiempo.');
  await expect(noTime).toBeHidden();
  await page.getByRole('button', { name: /Tiempo por pregunta/ }).click();
  await page.getByRole('menuitemradio', { name: '60 segundos' }).click();
  await expect(noTime).toBeVisible();
  await shot('portada');
  await page.getByRole('button', { name: 'Comenzar' }).click();

  await expect(page.getByText('Vale 1,5 puntos')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  const box = page.getByRole('textbox', { name: 'Tu respuesta' });
  await box.fill('Es una bomba que gasta energía.');
  await shot('antes-de-la-pauta');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Tu respuesta' })).toHaveValue(
    'Es una bomba que gasta energía.',
  );
  const next = page.getByRole('button', { name: 'Siguiente' });
  // Where it is in the page (a click below the fold scrolls it).
  const at = (l: typeof next) =>
    l.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return [
        Math.round(b.x),
        Math.round(
          b.y + ((document.getElementById('page-scroller')?.scrollTop ?? 0) + window.scrollY),
        ),
        Math.round(b.height),
      ];
    });
  const unseen = [await at(box), await at(next)];
  await page.getByRole('button', { name: 'Ver pauta' }).click();

  await expect(page.getByText('Respuesta modelo')).toBeVisible();
  // What was written stays where it was, to compare, and nothing above the rubric moves.
  await expect(box).toHaveValue('Es una bomba que gasta energía.');
  await expect(box).not.toBeEditable();
  expect([await at(box), await at(next)]).toEqual(unseen);
  const done = page.getByRole('button', { name: 'Listo' });
  const total = page.getByText(/^Marcaste/);
  // Where each one starts: the total's text grows to the right, nothing else changes.
  const boxes = async () => [await at(next), await at(done), await at(total)];
  const before = await boxes();
  await page.getByRole('switch', { name: /^1\. Dice que transporta/ }).click();
  await page.keyboard.press('2');
  await expect(total).toHaveText('Marcaste 0,4 de 1,5 puntos');
  // Nothing moves on marking: the button below, «Listo» and the total keep their place.
  expect(await boxes()).toEqual(before);
  await shot('criterios-marcados');
  await page.reload();
  await expect(page.getByRole('switch', { name: /^2\./ })).toBeChecked();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('status')).toHaveText(/Sacaste 0,4 de 1,5 \(27 %\)/);
  await expect(page.getByText('Idea clave: el transporte activo gasta energía.')).toBeVisible();
  await shot('veredicto');
  await next.click();

  await expect(page.getByText('Vale 1 punto')).toBeVisible();
  // The last question: «Ver resultado» instead of «Siguiente».
  const results = page.getByRole('button', { name: 'Ver resultado' });
  const empty = await at(results);
  await page.keyboard.press(' ');
  await expect(page.getByText('Respuesta modelo')).toBeVisible();
  expect(await at(results)).toEqual(empty);
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText(/Sacaste 1 de 1 \(100 %\)/);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Hay que repasar' })).toBeVisible();
  await expect(
    page.getByText('En las de desarrollo sacaste 1,4 de 2,5 puntos (buena desde el 60 %).'),
  ).toBeVisible();
  await expect(page.getByText('Tu puntaje')).toBeVisible();
  await shot('resultados');
  await page.getByRole('button', { name: 'Repetir solo las malas' }).click();
  await expect(page.getByText('Vale 1,5 puntos')).toBeVisible();
  await expect(page.getByLabel('Pregunta actual')).toHaveText('1 / 1');
  await expect(page.getByRole('textbox', { name: 'Tu respuesta' })).toHaveValue('');
});

test('in a round with time, an essay keeps the place of the bar it does not have: its text starts where the others’ does', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(URL);
  await page.getByRole('button', { name: /Tiempo por pregunta/ }).click();
  await page.getByRole('menuitemradio', { name: '60 segundos' }).click();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  const top = async (text: string) => (await page.getByText(text).boundingBox())!.y;
  await expect(page.getByRole('progressbar')).toBeVisible();
  const short = await top('¿Qué hebra se copia?');
  await page.getByRole('button', { name: 'Saltar' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await expect(page.getByText('Vale 1,5 puntos')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  expect(await top('Una célula inventada deja de fabricar una proteína de membrana.')).toBe(short);
});
