// E2e tests of the simple mode for a student who just arrived: turning a lecture on, studying with two buttons, the
// assessment's options, what «Modo avanzado» adds and that nothing moves.
import { expect, test } from './test';
import { ONLY_ACCEPTED } from './accepted';
import type { Page } from '@playwright/test';
import { DECK_URL, signIn } from './helpers';

/** A student who just arrived: without the preferences the other tests start with. */
test.use({ storageState: ONLY_ACCEPTED });

const COURSE_URL = '/semesters/1/courses/anatomia-1';
const CARDS_URL = `${COURSE_URL}/anki/certamen-1/cards`;
const front = (page: Page) => page.getByRole('region', { name: 'Frente de la tarjeta' });

test('a new student: enters the course, turns a lecture on and studies with two buttons', async ({
  page,
}) => {
  await signIn(page);
  const home = page.getByRole('region', { name: 'Hoy' });
  await expect(home).toContainText('Todavía no activas nada de lo que estás viendo');
  await page.getByRole('button', { name: /¿En qué semestre estás\?/ }).click();
  await page.getByRole('menuitemradio', { name: '1° Semestre' }).click();
  await home.getByRole('link', { name: 'Elegir qué estudiar' }).click();
  await expect(page).toHaveURL(new RegExp(`${COURSE_URL}#elegir$`));

  const week = page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' });
  await expect(week).not.toBeChecked();
  await expect(page.getByText('Sin activar').first()).toBeVisible();
  await week.click();
  await expect(week).toBeChecked();
  await expect(page.getByText('Qué estás estudiando · 1 de 1 activada')).toBeVisible();
  const today = page.getByRole('group', { name: 'Hoy en Certamen 1' });
  await expect(today).toContainText(/\d+ para hoy · ~\d+ min/);

  await page.goto(`${DECK_URL}/study`);

  const welcome = page.getByRole('dialog', { name: 'Cómo se estudia aquí' });
  await expect(welcome).toContainText('Intenta acordarte');
  await welcome.getByRole('button', { name: 'Entendido' }).click();
  await expect(welcome).toHaveCount(0);

  await expect(front(page).locator('.pregunta')).toHaveText('¿Cuántas vértebras cervicales hay?');
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  const answer = page.getByRole('group', { name: 'Responder' });
  await expect(answer.getByRole('button')).toHaveCount(2);
  await expect(answer.getByRole('button', { name: /^Otra vez/ })).toBeVisible();
  await answer.getByRole('button', { name: /^Bien/ }).click();
  await expect(front(page)).toContainText('Pregunta sin extra ni pista');

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(front(page).locator('.pregunta')).toHaveText('¿Cuántas vértebras cervicales hay?');
  await expect(page.getByText('Deshecho: Responder tarjeta')).toBeVisible();

  await page.keyboard.press('Space');
  await expect(page.getByRole('region', { name: 'Reverso de la tarjeta' })).toBeVisible();
  await page.keyboard.press('2');
  await expect(front(page)).toContainText('Pregunta sin extra ni pista');

  await page.getByRole('button', { name: 'Más' }).click();
  await expect(page.getByRole('menuitem', { name: /Enterrar/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: /Saltar por hoy/ }).click();
  await expect(page.getByText('Saltada por hoy.')).toBeVisible();

  await page.reload();
  await expect(front(page)).toBeVisible();
  await expect(welcome).toHaveCount(0);
});

test('with nothing turned on, «Estudiar» says what to do and links to where to do it', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/study`);
  await expect(
    page.getByRole('heading', { name: 'Todavía no activas esta materia' }),
  ).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Cómo se estudia aquí' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Elegir qué estudiar' }).click();
  await expect(page).toHaveURL(new RegExp(`${COURSE_URL}#elegir$`));
  await expect(page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' })).toBeVisible();
});

test('the assessment’s «Estudiar» keeps its size with either label, and the one shown is in its middle', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  const panel = page.getByRole('region', { name: 'Estudiar' });
  const measure = async (name: string) => {
    const button = panel.getByRole('link', { name, exact: true });
    await expect(button).toBeVisible();
    return button.evaluate((b) => {
      const box = b.getBoundingClientRect();
      const label = [...b.querySelectorAll(':scope > span > span')].find(
        (e) => getComputedStyle(e).visibility === 'visible',
      )!;
      const shown = label.getBoundingClientRect();
      return {
        box: [
          box.x,
          box.y + ((document.getElementById('page-scroller')?.scrollTop ?? 0) + window.scrollY),
          box.width,
          box.height,
        ].map(Math.round),
        off: [
          shown.x + shown.width / 2 - (box.x + box.width / 2),
          shown.y + shown.height / 2 - (box.y + box.height / 2),
        ].map((d) => Math.abs(Math.round(d))),
      };
    });
  };
  const choose = await measure('Elegir qué estudiar');
  // On a phone the long label is cut to one word, so the button is one line high.
  if (isMobile) {
    await expect(panel.getByText('Elegir', { exact: true })).toBeVisible();
    expect(choose.box[3]).toBeLessThanOrEqual(52);
  }
  await panel.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  const study = await measure('Estudiar');
  expect(study.box).toEqual(choose.box);
  for (const { off } of [choose, study]) expect(Math.max(...off)).toBeLessThanOrEqual(1);
});

test('the assessment’s page: new cards a day and the priorities studied, with its Extras always listed', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  const list = page.getByRole('list', { name: 'Submazos' });
  await expect(list.getByText('Mazo de prueba', { exact: true })).toBeVisible();
  // Its name is not a link: there is nothing more inside it, and the switch says what is studied.
  await expect(list.getByRole('link', { name: 'Mazo de prueba', exact: true })).toHaveCount(0);
  await expect(list.getByText('Extras', { exact: true })).toBeVisible();

  const load = page.getByRole('group', { name: 'Para hoy' }).getByRole('button');
  // All 12 of its cards: no card of a note waits for another day.
  await expect(load).toHaveText(/^12 nuevas/);
  await load.click();
  await expect(page.getByRole('group', { name: 'Para hoy' })).toContainText('Aprendiendo');

  const number = page.getByRole('spinbutton', { name: 'Tarjetas nuevas por día' });
  await expect(number).toHaveValue('20');
  await number.fill('2');
  await number.press('Enter');
  await expect(load).toHaveText(/^2 nuevas/);

  // The Extras of the test content are of priority 3: chosen, they add to what is new today.
  const p3 = page.getByRole('switch', { name: 'Prioridad 3' });
  await expect(p3).not.toBeChecked();
  await p3.click();
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Prioridad 3' })).toBeChecked();
  await expect(number).toHaveValue('2');
});

test('the word that priority 3 no longer comes arrives late and moves nothing', async ({
  page,
}) => {
  // A student who studied a card of 3 when it came by default and never chose: now the assessment has cards of 1.
  const seen = {
    noteGuid: 'extra-basica-1',
    ord: 0,
    deckId: '2059400111',
    phase: 'review',
    interday: true,
    remainingSteps: 0,
    due: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    interval: 6,
    stability: 6,
    difficulty: 5,
    reps: 1,
    lapses: 0,
    lastReview: new Date(Date.now() - 86_400_000).toISOString(),
    flag: 0,
    suspended: false,
    buriedUntil: null,
    leech: false,
    updatedAt: new Date(Date.now() - 86_400_000).toISOString(),
    priority: 3,
  };
  const study = (cards: unknown[]) =>
    JSON.stringify({
      preferences: { welcomeSeen: true },
      activations: [{ deckId: '1006809718735317183', active: true }],
      cards,
    });
  await signIn(page);
  await page.addInitScript(() => {
    const w = window as unknown as { shift: number };
    w.shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        value: number;
        sources: { node: Node | null }[];
      }[]) {
        const inside = e.sources.some((s) => {
          const el = s.node instanceof Element ? s.node : s.node?.parentElement;
          return !!el?.closest('#content');
        });
        if (inside) w.shift += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const open = async (cards: unknown[]) => {
    await page.evaluate((value) => localStorage.setItem('qv-demo-study', value), study(cards));
    await page.goto(`${COURSE_URL}/anki/certamen-1`);
    await expect(page.getByRole('switch', { name: 'Prioridad 3' })).toBeEnabled();
    await expect(page.getByRole('group', { name: 'Para hoy' }).getByRole('button')).toHaveText(
      /nuevas/,
    );
    await page.waitForTimeout(500);
    const panel = (await page.getByRole('region', { name: 'Estudiar' }).boundingBox())!;
    return {
      y: panel.y,
      shift: await page.evaluate(() => (window as unknown as { shift: number }).shift),
    };
  };
  const choice = page.getByRole('group', { name: 'Prioridades que estudias' });
  const without = await open([]);
  await expect(choice.getByRole('status')).toHaveCount(0);
  const word = await open([seen]);
  await expect(choice.getByRole('status')).toHaveText(
    'Ya estudiaste tarjetas de la prioridad 3: sus repasos siguen, pero sus nuevas no salen mientras esté apagada.',
  );
  expect(word.y).toBe(without.y);
  expect(word.shift).toBeLessThan(0.02);
});

test('the deck list ends with its last row, and the breakdown beside «Estudiar» leaves it in view', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  const panel = page.getByRole('region', { name: 'Estudiar' });
  const rows = page.getByRole('list', { name: 'Submazos' }).getByRole('listitem');
  // Its Extras (all of priority 3, not studied) is the last row; the deck above it is the one with new cards.
  await expect(rows.filter({ hasText: 'Mazo de prueba' }).first()).toContainText(
    'Hoy: solo nuevas',
  );
  await expect(rows.last()).toContainText('Fuera de tus prioridades');
  const last = (await rows.last().boundingBox())!;
  const bottom = (await panel.boundingBox())!;
  const padding = await panel.evaluate((e) => parseFloat(getComputedStyle(e).paddingBottom));
  expect(bottom.y + bottom.height - (last.y + last.height)).toBeLessThanOrEqual(padding + 2);

  if (isMobile) return;
  // The rows say new cards and reviews apart: the breakdown is only beside «Estudiar».
  await expect(rows.first().getByRole('button', { name: /para hoy/ })).toHaveCount(0);

  // Beside «Estudiar» it opens to the right: the button stays in view.
  const today = panel.getByRole('group', { name: 'Para hoy' });
  await today.getByRole('button').hover();
  await expect(today.getByRole('status')).toBeVisible();
  const beside = (await today.getByRole('status').boundingBox())!;
  const todayText = (await today.getByRole('button').boundingBox())!;
  const study = (await panel.getByRole('link', { name: 'Estudiar', exact: true }).boundingBox())!;
  expect(beside.x).toBeGreaterThanOrEqual(todayText.x + todayText.width);
  expect(beside.x).toBeGreaterThanOrEqual(study.x + study.width);
});

test('a course’s page, its decks and an assessment’s notes: the same small line under the title', async ({
  page,
}) => {
  await signIn(page);
  const under = async () => {
    const title = page.getByRole('main').getByRole('heading', { level: 1 });
    await expect(title).toBeVisible();
    return title.evaluate((h) => {
      const line = h.nextElementSibling!;
      const gap = line.getBoundingClientRect().top - h.getBoundingClientRect().bottom;
      return [Math.round(gap), getComputedStyle(line).fontSize];
    });
  };
  await page.goto(COURSE_URL);
  const course = await under();
  await page.goto(`${COURSE_URL}/anki`);
  expect(await under()).toEqual(course);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  expect(await under()).toEqual(course);
  await page.goto('/semesters/2/courses/biologia-celular/assessments/certamen-2/notes');
  expect(await under()).toEqual(course);
});

test('the course’s decks: the new cards a day of each assessment, in the box of the assessment’s page', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  const options = page.getByRole('region', { name: 'Opciones de Certamen 1' });
  await expect(options).toBeVisible();
  const there = (await options.boundingBox())!;

  await page.goto(`${COURSE_URL}/anki`);
  const box = page.getByRole('region', { name: 'Tarjetas nuevas por día en Anatomía I' });
  await expect(box).toContainText('Sin fecha de prueba');
  const here = (await box.boundingBox())!;
  expect([here.x, here.y, here.width].map(Math.round)).toEqual(
    [there.x, there.y, there.width].map(Math.round),
  );
  const number = box.getByRole('spinbutton', { name: 'Tarjetas nuevas por día en Certamen 1' });
  await expect(number).toHaveValue('20');
  await number.fill('7');
  await number.press('Enter');
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  const own = page.getByRole('spinbutton', { name: 'Tarjetas nuevas por día' });
  await expect(own).toHaveValue('7');
  // And the other way round: what the assessment's page saves is what the course's shows.
  await own.fill('9');
  await own.press('Enter');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('qv-demo-study')))
    .toContain('"newPerDay":9');
  await page.goto(`${COURSE_URL}/anki`);
  await expect(number).toHaveValue('9');
});

test('«Modo avanzado» adds options, and the four buttons are a choice of their own', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/settings/anki');
  await expect(page.getByRole('heading', { name: 'Anki general' })).toBeVisible();
  await expect(
    page.getByRole('spinbutton', { name: 'Límite del estudio por adelantado' }),
  ).toHaveCount(0);
  await page.getByRole('switch', { name: /Modo avanzado/ }).check();
  await expect(
    page.getByRole('spinbutton', { name: 'Límite del estudio por adelantado' }),
  ).toBeVisible();
  await expect(page.getByText('Sin guardar')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();

  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await expect(
    page.getByRole('button', { name: 'Configuración de S1 - Semana de prueba' }),
  ).toBeVisible();
  await expect(page.getByRole('table', { name: 'Submazos' })).toHaveCount(0);

  await page.goto(`${DECK_URL}/study`);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  await expect(page.getByRole('group', { name: 'Responder' }).getByRole('button')).toHaveCount(2);

  await page.goto('/settings/anki');
  await page.getByRole('switch', { name: 'Mostrar los 4 botones' }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
  await page.goto(`${DECK_URL}/study`);
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  await expect(page.getByRole('group', { name: 'Responder' }).getByRole('button')).toHaveCount(4);
});

test('studying in «Modo avanzado»: a flag and the answer move neither the bar nor the card', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/settings/anki');
  await page.getByRole('switch', { name: /Modo avanzado/ }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await page.goto(`${DECK_URL}/study`);
  const undo = page.getByRole('button', { name: 'Deshacer' });
  await expect(undo).toBeDisabled();
  await expect(front(page)).toBeVisible();
  const [bar, height] = [await undo.boundingBox(), (await front(page).boundingBox())?.height];
  await page.keyboard.press('Control+4');
  await expect(page.getByRole('img', { name: 'Marcador azul' })).toBeVisible();
  expect(await undo.boundingBox()).toEqual(bar);
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  const back = page.getByRole('region', { name: 'Reverso de la tarjeta' });
  await expect(back).toBeVisible();
  expect((await back.boundingBox())?.height).toBe(height);
});

test('the cards: no table nor Anki’s syntax, filters with their counts, and «Reportar error» in the viewer', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto(CARDS_URL);
  await expect(page.getByText('7 notas · 16 tarjetas')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Vista' })).toHaveCount(0);
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Olvidar/ })).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'Filtros' }).click();
  const filters = isMobile
    ? page.getByRole('dialog', { name: 'Filtros' })
    : page.getByRole('complementary', { name: 'Filtros' });
  await expect(filters.getByRole('radio', { name: /^Sin ver 7/ })).toBeEnabled();
  await expect(filters.getByRole('radio', { name: /^Ocultas 0/ })).toBeDisabled();
  if (isMobile) await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^¿Cuántas vértebras cervicales hay\?/ }).click();
  const actions = page.getByRole('toolbar', { name: 'Acciones de la tarjeta' });
  await actions.getByRole('button', { name: 'Reportar error' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reportar error' });
  await dialog.getByLabel('¿Qué está mal?').fill('Una falta de ortografía');
  await dialog.getByRole('button', { name: 'Enviar' }).click();
  await expect(actions.getByText('Gracias: tu reporte le llegó al autor.')).toBeVisible();
});

test('on a small phone: nothing scrolls sideways, and the welcome can be closed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await signIn(page);
  const sideways = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  for (const url of [
    '/home',
    COURSE_URL,
    `${COURSE_URL}/anki/certamen-1`,
    DECK_URL,
    '/settings/anki',
    CARDS_URL,
  ]) {
    await page.goto(url);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect.poll(sideways, { message: url }).toBe(0);
  }
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await expect(page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' })).toBeChecked();
  await page.goto(`${DECK_URL}/study`);
  const close = page.getByRole('button', { name: 'Entendido' });
  await expect(close).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('heading', { name: 'Cómo se estudia aquí' })).toBeInViewport();
  await close.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(sideways).toBe(0);
});

test('showing the answer does not change the size of the card, nor move what is below', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await page.goto(`${DECK_URL}/study`);
  await page.getByRole('button', { name: 'Entendido' }).click();
  const show = page.getByRole('button', { name: 'Mostrar respuesta' });
  await expect(front(page)).toBeVisible();
  const card = (await front(page).boundingBox())!;
  const bar = (await show.boundingBox())!;
  await show.click();
  const back = page.getByRole('region', { name: 'Reverso de la tarjeta' });
  await expect(back).toBeVisible();
  expect(await back.boundingBox()).toEqual(card);
  const again = (await page.getByRole('button', { name: /^Otra vez/ }).boundingBox())!;
  expect(again.y).toBe(bar.y);
  expect(again.height).toBe(bar.height);
});

test('nothing moves while a slow deck arrives', async ({ page }) => {
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await page.route('**/api/decks/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  const list = page.getByRole('list', { name: 'Submazos' });
  await expect(list).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  const before = (await list.boundingBox())!;
  const load = page.getByRole('group', { name: 'Para hoy' }).getByRole('button');
  await expect(load).toHaveText(/nuevas/);
  await expect(page.getByRole('table')).toHaveCount(0);
  expect((await list.boundingBox())!.y).toBe(before.y);

  await page.goto(COURSE_URL);
  const line = page.getByRole('button', { name: /Qué estás estudiando/ });
  await expect(line).toBeVisible();
  const y = (await line.boundingBox())!.y;
  await expect(page.getByRole('group', { name: 'Hoy en Certamen 1' })).toContainText(/para hoy/);
  expect((await line.boundingBox())!.y).toBe(y);
});

test('the home page on a phone: the name of the course over its load and its button', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'on a wide screen they fit side by side');
  await signIn(page);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await page.goto('/home');
  const today = page.getByRole('region', { name: 'Hoy' });
  const study = today.getByRole('link', { name: 'Estudiar' });
  await expect(study).toBeVisible();
  const name = (await today.getByRole('link', { name: /Anatomía I/ }).boundingBox())!;
  expect(name.y + name.height).toBeLessThanOrEqual((await study.boundingBox())!.y);
});

test('after studying, a new visit shows the answered lecture turned on, also after turning modes', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/settings/anki');
  await page.getByRole('switch', { name: /Modo avanzado/ }).check();
  await page.getByRole('switch', { name: 'Mostrar los 4 botones' }).check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    page.getByRole('spinbutton', { name: 'Límite del estudio por adelantado' }),
  ).toBeVisible();

  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' }).click();
  await page.goto(`${DECK_URL}/study`);
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  await page.keyboard.press('4');
  await expect(front(page)).toContainText('Pregunta sin extra ni pista');

  await page.goto('/settings/anki');
  await page.getByRole('switch', { name: /Modo avanzado/ }).uncheck();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(
    page.getByRole('spinbutton', { name: 'Límite del estudio por adelantado' }),
  ).toHaveCount(0);
  await page.goto(`${COURSE_URL}/anki/certamen-1`);
  await expect(page.getByRole('switch', { name: 'Activar S1 - Semana de prueba' })).toBeChecked();
  await page.goto(`${CARDS_URL}?state=seen`);
  await expect(page.getByText('1 nota · 1 tarjeta')).toBeVisible();
});
