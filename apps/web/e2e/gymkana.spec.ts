// E2e tests of the gymkana: its page, a round written (nothing moves, it survives a reload, the cards' dates stay), its
// results and priorities, reporting a station and the way back from its deck's screens.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const COURSE = '/semesters/2/courses/anatomia-2';
const GYMKANA = `${COURSE}/assessments/certamen-2/gymkana`;

/** From now on, what moves; with `within`, only what moves inside that element (the page, without the site's bar). */
async function watchShifts(page: Page, within?: string) {
  await page.evaluate((selector) => {
    const w = window as unknown as { __shift: number };
    w.__shift = 0;
    type Shift = PerformanceEntry & { value: number; sources: { node: Node | null }[] };
    new PerformanceObserver((list) => {
      const box = selector ? document.querySelector(selector) : null;
      for (const e of list.getEntries() as Shift[]) {
        if (!box || e.sources.some((x) => x.node && box.contains(x.node))) w.__shift += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: false });
  }, within);
}
const shifts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shift: number }).__shift);

/**
 * Until the title's font is drawn. On a busy machine a reload can draw the title in the fallback font and move its
 * letters a few pixels when its own comes in: that move is the browser's, not the page's.
 */
const fontsIn = (page: Page) =>
  page.waitForFunction(
    () =>
      document.fonts.status === 'loaded' &&
      [...document.fonts].some(
        (f) => f.family.replace(/["']/g, '') === 'Source Serif 4 Variable' && f.status === 'loaded',
      ) &&
      new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
  );

/** «Estación 1 de 2» on a computer, «1 / 2» on a phone. */
const station = (page: Page, i: number, n: number) =>
  page.getByText(new RegExp(`^(Estación ${i} de ${n}|${i} / ${n})$`)).filter({ visible: true });

const studyRows = (page: Page) =>
  page.evaluate(() => [
    localStorage.getItem('qv-demo-study'),
    localStorage.getItem('qv-demo-cards'),
  ]);

test('the gymkana from the course: its card, its page and a round written, reloaded and finished', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(COURSE);
  const card = page.getByRole('link', { name: /^Gymkana.*6 estaciones/ });
  await card.click();
  await expect(page).toHaveURL(GYMKANA);
  await expect(page.getByRole('heading', { level: 1, name: 'Gymkana' })).toBeVisible();
  await expect(page.getByText('6 estaciones · 4 son de prioridad 1')).toBeVisible();
  // «Modo Anki» first; «Modo CA» is the other tab, and the address keeps it.
  await expect(page.getByRole('tab', { name: /Modo Anki/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('group', { name: 'Hoy en la gymkana' })).toBeVisible();
  await page.getByRole('tab', { name: /Modo CA/ }).click();
  await expect(page).toHaveURL(`${GYMKANA}?modo=ca`);
  await expect(page.getByRole('group', { name: 'Hoy en la gymkana' })).toHaveCount(0);
  await expect(page.getByText('4 estaciones elegidas')).toBeVisible();
  const before = await studyRows(page);

  await page.getByRole('switch', { name: 'Cuello' }).click();
  await expect(page.getByText('2 estaciones elegidas')).toBeVisible();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page).toHaveURL(`${GYMKANA}/write`);
  await expect(station(page, 1, 2)).toBeVisible();

  // The photo is there before answering; the verdict comes under it and nothing moves.
  const box = page.getByRole('textbox', { name: 'Tu respuesta' });
  await expect(box).toBeFocused();
  await page.waitForTimeout(300);
  await watchShifts(page);
  await box.fill('algo que no es');
  await box.press('Enter');
  await expect(page.getByText('Mala', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Siguiente estación' })).toBeFocused();
  expect(await shifts(page)).toBe(0);
  await page.getByRole('button', { name: 'Contarla como buena' }).click();
  await expect(page.getByText(/Buena \(la corregiste tú\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente estación' }).click();
  await expect(station(page, 2, 2)).toBeVisible();

  await page.reload();
  await expect(station(page, 2, 2)).toBeVisible();
  await page.getByRole('textbox', { name: 'Tu respuesta' }).fill('n optico');
  await page.getByRole('button', { name: 'Responder' }).click();
  await page.getByRole('button', { name: 'Ver el resultado' }).click();
  await expect(page.getByRole('heading', { name: /de 2 buenas$/ })).toBeVisible();

  // A round of writing is not studying: the cards' rows and the deck's switch are as they were.
  expect(await studyRows(page)).toEqual(before);
  await page.getByRole('link', { name: 'Otra ronda' }).click();
  await expect(page).toHaveURL(`${GYMKANA}?modo=ca`);
  await expect(page.getByText(/^Tu última ronda: \d de 2 buenas\.$/)).toBeVisible();

  // «Estadísticas», from the «Modo CA» panel: the round in the figures and in the list, and nothing moves while it
  // loads.
  await page.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(page).toHaveURL(`${GYMKANA}/stats`);
  await page.reload();
  await fontsIn(page);
  await watchShifts(page, 'main');
  const figures = page.getByRole('region', { name: 'Tus resultados en el Modo CA' });
  await expect(figures.getByText('Rondas terminadas')).toBeVisible();
  await expect(figures.getByText('Estaciones respondidas').locator('xpath=..')).toContainText('2');
  await expect(
    page.getByRole('heading', { name: 'Tus rondas' }).locator('xpath=..').getByRole('listitem'),
  ).toHaveCount(1);
  await page.waitForTimeout(300);
  expect(await shifts(page)).toBe(0);
});

test('what a priority means, folded under the count', async ({ page }) => {
  await signIn(page);
  await page.goto(GYMKANA);
  const help = page.getByText('¿Qué es la prioridad?');
  await expect(help).toBeVisible();
  await expect(page.getByText(/^Lo que pide la guía del TP/)).toBeHidden();
  await help.click();
  await expect(page.getByText(/^Lo que pide la guía del TP/)).toBeVisible();
});

test('from «Modo Anki», studying and the stations go back to the gymkana', async ({ page }) => {
  await signIn(page);
  await page.goto(GYMKANA);
  await page.getByRole('button', { name: 'Estudiar' }).click();
  await expect(page).toHaveURL(`${COURSE}/anki/certamen-2/gymkana/study?from=gymkana`);
  await page.reload();
  await page.getByRole('link', { name: 'Volver a Gymkana' }).click();
  await expect(page).toHaveURL(GYMKANA);
  await expect(page.getByRole('tab', { name: /Modo Anki/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('link', { name: 'Ver las estaciones' }).click();
  await expect(page).toHaveURL(/\/anki\/certamen-2\/cards\?.*from=gymkana/);
  await page
    .getByRole('navigation', { name: 'Ruta' })
    .getByRole('link', { name: 'Gymkana' })
    .click();
  await expect(page).toHaveURL(GYMKANA);
});

test('a station can be reported with its code', async ({ page }) => {
  await signIn(page);
  await page.goto(`${GYMKANA}?modo=ca`);
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(
    page.getByText(/^(Estación 1 de \d|1 \/ \d)$/).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Más' }).click();
  await page.getByRole('menuitem', { name: 'Reportar error' }).click();
  const dialog = page.getByRole('dialog', { name: /Reportar error/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/T-PR-G2-000\d\.1/);
});

test('«Estudiar» turns the gymkana on, and coming back offers to undo it; nothing moves while today loads', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(GYMKANA);
  await watchShifts(page, 'main');
  const today = page.getByRole('group', { name: 'Hoy en la gymkana' });
  await expect(today).toContainText(/Hoy: \d+ nuevas/);
  await expect(today.getByText('Sin activar: al estudiar se activa.')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await shifts(page)).toBe(0);
  await page.getByRole('button', { name: 'Estudiar' }).click();
  await expect(page).toHaveURL(`${COURSE}/anki/certamen-2/gymkana/study?from=gymkana`);
  await expect(page.getByText('¿Qué estructura señala el alfiler rojo?')).toBeVisible();
  await page.getByRole('link', { name: 'Volver a Gymkana' }).click();
  await expect(page.getByText('Se activó «Gymkana»')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Estudiar' })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('button', { name: 'Estudiar' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
    'href',
    `${COURSE}/anki/certamen-2/gymkana/stats?from=gymkana`,
  );
});

test('«Modo Anki» has the assessment’s options, in its place from the start and inside the page', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(GYMKANA);
  await watchShifts(page, 'main');
  const options = page.getByRole('region', { name: 'Opciones' });
  await expect(options).toBeVisible();
  await expect(options.getByRole('spinbutton', { name: 'Tarjetas nuevas por día' })).toBeEnabled();
  await expect(
    options.getByRole('link', { name: 'la página del certamen en Anki' }),
  ).toHaveAttribute('href', `${COURSE}/anki/certamen-2`);
  await expect(page.getByRole('group', { name: 'Hoy en la gymkana' })).toContainText(
    /Hoy: \d+ nuevas/,
  );
  await page.waitForTimeout(300);
  expect(await shifts(page)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('«Modo Anki» chooses the regions and sources its new cards come from; nothing moves, and it is kept', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(GYMKANA);
  await watchShifts(page, 'main');
  const options = page.getByRole('region', { name: 'Opciones' });
  const regions = options.getByRole('group', { name: 'Regiones' });
  await expect(options.getByRole('group', { name: 'Fuente de las imágenes' })).toBeVisible();
  const orbit = regions.getByRole('switch', { name: 'Órbita' });
  await expect(orbit).toBeEnabled();
  await expect(orbit).toBeChecked();
  const today = page.getByRole('group', { name: 'Hoy en la gymkana' });
  await expect(today).toContainText(/Hoy: \d+ nuevas/);
  const news = async () => Number(/Hoy: (\d+) nueva/.exec(await today.innerText())?.[1]);
  await page.waitForTimeout(300);
  expect(await shifts(page)).toBe(0);
  const before = await news();
  await expect.poll(news).toBe(before);

  // The orbit's two stations of priority 1 stop coming as new.
  await orbit.click();
  await expect(orbit).not.toBeChecked();
  await expect.poll(news).toBe(before - 2);
  await page.waitForTimeout(300);
  expect(await shifts(page)).toBe(0);

  await page.reload();
  await expect(
    page.getByRole('region', { name: 'Opciones' }).getByRole('switch', { name: 'Órbita' }),
  ).not.toBeChecked();
  await expect.poll(news).toBe(before - 2);
});
