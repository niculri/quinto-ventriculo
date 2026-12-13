// E2e tests that run axe (WCAG 2.2 A and AA) on every page and popup, in the light and the dark theme. Touch sizes,
// keyboard and screen reader have their own specs.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { DECK_URL } from './helpers';
import { ONLY_ACCEPTED } from './accepted';
import { expectNoViolationsInBothThemes as axe } from './a11y';

// The phone's layout is checked in WebKit (the iPhone project): the same pages a second time in Chromium would only add
// minutes to the CI.
test.skip(
  ({ isMobile, browserName }) => isMobile && browserName === 'chromium',
  'phone: in WebKit',
);

const COURSE = '/semesters/1/courses/anatomia-1';
const BIOCEL = '/semesters/2/courses/biologia-celular';
const ARTICLE = `${BIOCEL}/notes/11-traduccion`;
const TEST_URL = `${BIOCEL}/tests/certamen-2/preguntas-de-practica`;
const GYMKANA = '/semesters/2/courses/anatomia-2/assessments/certamen-2/gymkana';

const PUBLIC = ['/', '/privacy', '/terms', '/licenses', '/about'];

const SIGNED_IN = [
  '/home',
  '/courses',
  '/semesters/1',
  '/semesters/2',
  COURSE,
  BIOCEL,
  `${BIOCEL}/assessments/certamen-2/notes`,
  `${BIOCEL}/assessments/certamen-2/tests`,
  ARTICLE,
  `${TEST_URL}/pautas`,
  GYMKANA,
  `${GYMKANA}?modo=ca`,
  `${GYMKANA}/stats`,
  `${COURSE}/anki`,
  `${COURSE}/anki/certamen-1`,
  `${COURSE}/anki/certamen-1/cards`,
  `${COURSE}/anki/certamen-1/cards?view=table`,
  `${COURSE}/anki/certamen-1/cards/practice`,
  `${DECK_URL}/study`,
  `${COURSE}/anki/certamen-1/review`,
  '/settings/account',
  '/settings/courses',
  '/settings/reports',
  '/settings/anki',
  '/settings/deck-options',
  '/search?q=ribosoma',
  '/help',
  '/news',
  '/admin/releases',
  '/admin/announcements',
  '/admin/reports',
  '/admin/usage',
  '/admin/errors',
  '/admin/cards',
  '/admin/access',
  '/admin/site',
  '/admin/unpublished',
  '/no-existe',
];

async function settled(page: Page) {
  await expect(page.locator('h1, [role="region"][aria-label^="Frente"]').first()).toBeVisible();
  await expect(page.getByText(/^(Cargando|Preparando)/)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
}

const signedIn = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('qv-demo-session', '1'));

for (const route of PUBLIC) {
  test(`axe without a session: ${route}`, async ({ page }) => {
    await page.goto(route);
    await settled(page);
    await axe(page, route);
  });
}

for (const route of SIGNED_IN) {
  test(`axe with a session: ${route}`, async ({ page }) => {
    await signedIn(page);
    await page.goto(route);
    await settled(page);
    await axe(page, route);
  });
}

// The admin mode adds its own text to the bar and the logo (and its tags, on pages that only an administrator sees).
test.describe('the admin mode', () => {
  for (const route of ['/home', '/courses', BIOCEL, ARTICLE, `${DECK_URL}/study`]) {
    test(`axe in the admin mode: ${route}`, async ({ page }) => {
      await signedIn(page);
      await page.addInitScript(() => localStorage.setItem('qv-admin-mode', 'admin'));
      await page.goto(route);
      await settled(page);
      await expect(page.locator('[data-admin-mode-mark]')).toBeAttached();
      await axe(page, `modo admin ${route}`);
    });
  }

  test('axe with the account menu open: the row of the mode, in both modes', async ({ page }) => {
    // Two pages read by axe and a reload: on the CI's runner WebKit passes the 30 s of a test.
    test.slow();
    await signedIn(page);
    await page.goto('/home');
    await settled(page);
    await page.getByRole('button', { name: /tu cuenta$/i }).click();
    await expect(page.getByRole('menuitemcheckbox', { name: /^Modo admin/ })).toBeVisible();
    await axe(page, 'menú de la cuenta, modo estudiante');
    await page.keyboard.press('Escape');
    await page.addInitScript(() => localStorage.setItem('qv-admin-mode', 'admin'));
    await page.reload();
    await settled(page);
    await page.getByRole('button', { name: /tu cuenta$/i }).click();
    await expect(page.getByRole('menuitemcheckbox', { name: /^Modo admin/ })).toBeChecked();
    await axe(page, 'menú de la cuenta, modo admin');
  });
});

test.describe('popups', () => {
  test.beforeEach(({ page }) => signedIn(page));

  test('the image viewer and the report of an image', async ({ page }) => {
    await page.goto(ARTICLE);
    await settled(page);
    await page.getByRole('button', { name: /Ampliar la imagen/ }).click();
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await axe(page, 'visor');
    await viewer.getByRole('button', { name: 'Reportar esta imagen' }).click();
    await expect(page.getByRole('dialog', { name: /Reportar/ })).toBeVisible();
    await axe(page, 'reportar imagen');
  });

  test('studying: «Más» and «Reportar error»; the card viewer of the cards page', async ({
    page,
  }) => {
    await page.goto(`${DECK_URL}/study`);
    await settled(page);
    await page.getByRole('button', { name: 'Más' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await axe(page, 'menú Más');
    await page.getByRole('menuitem', { name: 'Reportar error' }).click();
    await expect(page.getByRole('dialog', { name: /Reportar/ })).toBeVisible();
    await axe(page, 'reportar tarjeta');

    await page.goto(`${COURSE}/anki/certamen-1/cards`);
    await settled(page);
    await page.locator('[data-position="0"]').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await axe(page, 'visor de tarjetas');
  });

  test('a deck’s configuration, the search, the account menu, the bell and the phone’s menu', async ({
    page,
    isMobile,
  }) => {
    // Five popups, each one read by axe: on the CI's runner WebKit passes the 30 s of a test.
    test.slow();
    await page.goto(`${COURSE}/anki/certamen-1`);
    await settled(page);
    await page
      .getByRole('button', { name: /Configuración de/ })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await axe(page, 'configuración del mazo');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Buscar en la página/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.type('ribo');
    await axe(page, 'buscador');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /tu cuenta$/i }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await axe(page, 'menú de la cuenta');
    await page.keyboard.press('Escape');

    await page
      .getByRole('banner')
      .getByRole('button', { name: /^Novedades/ })
      .click();
    await expect(page.getByRole('menu')).toBeVisible();
    await axe(page, 'campana de novedades');
    await page.keyboard.press('Escape');

    if (isMobile) {
      await page.getByRole('button', { name: 'Abrir el menú' }).click();
      await expect(page.getByRole('dialog', { name: 'Menú' })).toBeVisible();
      await axe(page, 'menú del teléfono');
    }
  });

  test('a test’s question, its verdict and its photo zoomed', async ({ page }) => {
    await page.goto(`${TEST_URL}/pautas`);
    await settled(page);
    await page.getByRole('button', { name: 'Comenzar' }).click();
    const options = page.getByRole('list', { name: 'Alternativas' }).getByRole('button');
    await expect(options.first()).toBeVisible();
    await axe(page, 'pregunta');
    await options.first().click();
    await expect(page.getByRole('region', { name: 'Pregunta' }).getByRole('status')).toHaveText(
      /Correcta|Incorrecta/,
    );
    await axe(page, 'veredicto');
    const photo = page.getByRole('button', { name: /Ampliar la imagen/ });
    while (!(await photo.isVisible())) {
      await page.getByRole('button', { name: 'Siguiente' }).click();
      if (!(await photo.isVisible())) await options.first().click();
    }
    await photo.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await axe(page, 'foto ampliada');
  });

  test('an essay: its box, its rubric with a criterion marked, and its verdict', async ({
    page,
  }) => {
    await page.goto(`${TEST_URL}/nuevas`);
    await settled(page);
    await page.getByRole('button', { name: /Tipo de pregunta/ }).click();
    await page.getByRole('menuitemradio', { name: 'Desarrollo' }).click();
    await page.getByRole('button', { name: 'Comenzar' }).click();
    await expect(page.getByRole('textbox', { name: 'Tu respuesta' })).toBeVisible();
    await axe(page, 'pregunta de desarrollo');
    await page.getByRole('button', { name: 'Ver pauta' }).click();
    await page.getByRole('switch', { name: /^1\./ }).click();
    await expect(page.getByText(/^Marcaste 0,1 de/)).toBeVisible();
    await axe(page, 'pauta de una pregunta de desarrollo');
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByRole('region', { name: 'Pregunta' }).getByRole('status')).toHaveText(
      /Sacaste/,
    );
    await axe(page, 'veredicto de una pregunta de desarrollo');
  });
});

test('a test’s results', async ({ page }) => {
  await signedIn(page);
  await page.goto(`${TEST_URL}/pautas`);
  await settled(page);
  await page.getByRole('button', { name: 'Comenzar' }).click();
  const options = page.getByRole('list', { name: 'Alternativas' }).getByRole('button');
  const results = page.getByRole('button', { name: 'Ver resultado' });
  for (let i = 0; i < 5; i++) {
    await options.first().click();
    await expect(page.getByRole('button', { name: /^(Siguiente|Ver resultado)$/ })).toBeEnabled();
    if (await results.isVisible()) break;
    await page.getByRole('button', { name: 'Siguiente' }).click();
  }
  await results.click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await axe(page, 'resultados del test');
});

test.describe('popups of a student who just arrived', () => {
  test.use({ storageState: ONLY_ACCEPTED });

  test('the welcome to study', async ({ page }) => {
    await signedIn(page);
    await page.addInitScript(() =>
      localStorage.setItem(
        'qv-demo-study',
        JSON.stringify({ activations: [{ deckId: '1006809718735317183', active: true }] }),
      ),
    );
    await page.goto(`${DECK_URL}/study`);
    await expect(page.getByRole('dialog', { name: 'Cómo se estudia aquí' })).toBeVisible();
    await axe(page, 'bienvenida');
  });

  test('the terms on entering', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await signedIn(page);
    await page.goto('/home');
    await expect(page.getByRole('dialog')).toBeVisible();
    await axe(page, 'términos');
    await context.close();
  });
});
