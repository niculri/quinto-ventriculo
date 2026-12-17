// E2e tests of the deck list: «Estudiar» on a topic off turns it on and offers to undo it, rows say reviews and what is
// left to see, the new cards a day are the assessment's (said once), and nothing in a row moves when it turns on.
import { expect, test } from './test';
import { ONLY_ACCEPTED } from './accepted';
import { signIn } from './helpers';

test.use({ storageState: ONLY_ACCEPTED });

const ASSESSMENT_URL = '/semesters/1/courses/anatomia-1/anki/certamen-1';
// The topic's row, not the list's last: its «Extras», all of priority 3, is listed under it.
const TOPIC = { name: 'Activar Mazo de prueba' };

test('«Estudiar» on a topic off turns it on and opens it; back on the list, «Deshacer»', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(ASSESSMENT_URL);
  const list = page.getByRole('list', { name: 'Submazos' });
  const topic = list.getByRole('switch', TOPIC);
  const row = list.getByRole('listitem').filter({ has: page.getByRole('switch', TOPIC) });
  await expect(topic).not.toBeChecked();
  await expect(row).toContainText('Sin activar');
  await expect(row).toContainText(/^\D*\d+ sin ver(?! de)/);

  await list.getByRole('button', { name: 'Activar y estudiar Mazo de prueba' }).click();
  await page
    .getByRole('dialog', { name: 'Cómo se estudia aquí' })
    .getByRole('button', { name: 'Entendido' })
    .click();
  await expect(page.getByRole('button', { name: 'Mostrar respuesta' })).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar respuesta' }).click();
  await page
    .getByRole('group', { name: 'Responder' })
    .getByRole('button', { name: /^Bien/ })
    .click();

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${ASSESSMENT_URL}$`));
  const notice = page.getByRole('status').filter({ hasText: 'Se activó «Mazo de prueba»' });
  await expect(notice).toBeVisible();
  await expect(topic).toBeChecked();
  await expect(row).toContainText(/\d+ sin ver de \d+/);
  // One card seen and remembered is «100 %» of dominio, on one line.
  const meter = page.locator('[data-mastery]').first();
  await expect(meter).toContainText('100 %');
  expect((await meter.boundingBox())!.height).toBeLessThanOrEqual(20);

  await notice.getByRole('button', { name: 'Deshacer' }).click();
  await expect(notice).toHaveCount(0);
  await expect(topic).not.toBeChecked();
  // What was seen stays seen, even turned off.
  await expect(row).toContainText(/\d+ sin ver de \d+/);
});

test('turning a topic on moves nothing in its row nor the rows below', async ({ page }) => {
  await signIn(page);
  await page.goto(ASSESSMENT_URL);
  const list = page.getByRole('list', { name: 'Submazos' });
  const rows = list.getByRole('listitem');
  const topic = list.getByRole('switch', TOPIC);
  const row = rows.filter({ has: page.getByRole('switch', TOPIC) });
  await expect(row).toContainText('Sin activar');
  // On the page, not on the screen: a click can scroll a phone's screen.
  const boxes = async () =>
    Promise.all(
      [rows.first(), row, rows.last(), topic].map((l) =>
        l.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return {
            y: Math.round(
              r.top + ((document.getElementById('page-scroller')?.scrollTop ?? 0) + window.scrollY),
            ),
            height: Math.round(r.height),
          };
        }),
      ),
    );
  const before = await boxes();
  await topic.click();
  await expect(row).toContainText('Hoy: solo nuevas');
  const after = await boxes();
  for (const [i, b] of before.entries()) {
    expect([i, after[i]!.y, after[i]!.height]).toEqual([i, b.y, b.height]);
  }
  await expect(rows.first().getByRole('switch')).toBeChecked();
});

test('the new cards a day are the assessment’s: said beside its number and once, beside «Estudiar»', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(ASSESSMENT_URL);
  await expect(page.getByText(/^Vale para todo Certamen 1, no por tema: /)).toBeVisible();
  const list = page.getByRole('list', { name: 'Submazos' });
  const topic = list.getByRole('switch', TOPIC);
  await topic.click();
  await expect(page.getByRole('group', { name: 'Para hoy' }).getByRole('button')).toHaveText(
    /^\d+ nuevas · ~\d+ min$/,
  );
  const row = list.getByRole('listitem').filter({ has: page.getByRole('switch', TOPIC) });
  await expect(row).toContainText('Hoy: solo nuevas');
});
