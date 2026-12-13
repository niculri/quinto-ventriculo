// E2e tests of «Administración»: hidden from a student, nothing moves, «Acceso», «Fuera del sitio» and the chart of
// «Uso». `qv-demo-role` turns the demo's administrator into another.
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { signIn } from './helpers';

const SECTIONS = [
  ['Publicaciones', '/admin/releases', 'Publicaciones'],
  ['Ajustes', '/admin/site', 'Ajustes'],
  ['Uso', '/admin/usage', 'Uso'],
  ['Anuncios', '/admin/announcements', 'Anuncios'],
  ['Fuera del sitio', '/admin/unpublished', 'Fuera del sitio'],
  ['Reportes', '/admin/reports', 'Reportes'],
  ['Acceso', '/admin/access', 'Acceso'],
  ['Calidad de las tarjetas', '/admin/cards', 'Calidad de las tarjetas'],
  ['Errores', '/admin/errors', 'Errores'],
] as const;

/**
 * Where each element is (page coordinates), at every frame while `act` runs and a little after: one box each if
 * nothing moved ('none' while it is not there).
 */
async function boxesWhile(
  page: Page,
  selectors: string[],
  act: () => Promise<void>,
  /** Only where it starts (a title whose text changes changes its width). */
  onlyPlace = false,
) {
  await page.evaluate(
    ({ sels, onlyPlace }) => {
      const w = window as unknown as { boxes_: Record<string, string[]> };
      w.boxes_ = Object.fromEntries(sels.map((s) => [s, []]));
      let n = 0;
      const take = () => {
        for (const s of sels) {
          const e = document.querySelector(s);
          const b = e?.getBoundingClientRect();
          const where = b
            ? (onlyPlace
                ? [b.x, b.y + window.scrollY]
                : [b.x, b.y + window.scrollY, b.width, b.height]
              )
                .map(Math.round)
                .join(',')
            : 'none';
          if (!w.boxes_[s]!.includes(where)) w.boxes_[s]!.push(where);
        }
        if (++n < 120) requestAnimationFrame(take);
      };
      requestAnimationFrame(take);
    },
    { sels: selectors, onlyPlace },
  );
  await act();
  await page.waitForTimeout(1500);
  return page.evaluate(() => (window as unknown as { boxes_: Record<string, string[]> }).boxes_);
}

async function sectionsMenu(page: Page) {
  const own = page.getByRole('navigation', { name: 'Secciones de la administración' });
  return (await own.isVisible()) ? own : page.getByRole('navigation', { name: 'Menú del sitio' });
}

test('a student does not see «Administración» nor opens any of its pages', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('qv-demo-role', 'student'));
  await signIn(page);
  await page.getByRole('button', { name: 'Tu cuenta' }).click();
  await expect(page.getByRole('menuitem', { name: /Opciones/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Administración/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  for (const url of [
    '/admin',
    '/admin/access',
    '/admin/usage',
    '/admin/unpublished',
    '/settings/admin',
  ]) {
    await page.goto(url);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Esta página no aparece ni en el Netter' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Administración' })).toHaveCount(0);
  }
});

test('from the account menu to «Administración»; changing section moves nothing at any frame', async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Tu cuenta' }).click();
  await page.getByRole('menuitem', { name: /Administración/ }).click();
  await expect(page).toHaveURL(/\/admin\/site$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Administración' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Ajustes' })).toBeVisible();
  await page.goto('/settings/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Opciones' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Publicaciones' })).toHaveCount(0);
  await page.goto('/settings/admin/releases');
  await expect(page).toHaveURL(/\/admin\/releases$/);
  await expect(page.getByRole('heading', { name: 'Lista de revisión' })).toBeVisible();

  const menu = await sectionsMenu(page);
  const FIXED = ['nav[aria-label="Ruta"]', 'main h1', 'main h2'];
  for (const [label, url, title] of [...SECTIONS.slice(1), SECTIONS[0]]) {
    const boxes = await boxesWhile(
      page,
      FIXED,
      async () => {
        await menu.getByRole('link', { name: label, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${url}$`));
        await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
      },
      true,
    );
    for (const s of FIXED) expect(boxes[s], `${label}: ${s}`).toHaveLength(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
});

test('entering and loading «Administración»: the frame of «Opciones», and nothing moves from the first frame', async ({
  page,
  isMobile,
}) => {
  const PLACES = ['main nav[aria-label="Ruta"]', 'main h1', 'main h2'];
  await page.addInitScript((sels) => {
    const w = window as unknown as { places_: Record<string, string[]> };
    w.places_ = Object.fromEntries(sels.map((s) => [s, []]));
    let n = 0;
    const take = () => {
      for (const s of sels) {
        const b = document.querySelector(s)?.getBoundingClientRect();
        if (!b) continue;
        const where = [b.x, b.y + window.scrollY].map(Math.round).join(',');
        if (!w.places_[s]!.includes(where)) w.places_[s]!.push(where);
      }
      if (++n < 600) requestAnimationFrame(take);
    };
    requestAnimationFrame(take);
  }, PLACES);
  const frameOf = async () => {
    const main = page.getByRole('main');
    const a = (await main.getByRole('navigation', { name: 'Ruta' }).boundingBox())!;
    const b = (await main.getByRole('heading', { level: 1 }).boundingBox())!;
    const width = await main.evaluate((m) => m.getBoundingClientRect().width);
    return (isMobile ? [a.x, a.y, width] : [a.x, a.y, b.x, b.y, width]).map(Math.round);
  };
  await signIn(page);
  await page.goto('/settings/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Opciones' })).toBeVisible();
  const options = await frameOf();
  for (const [, url, title] of SECTIONS) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
    await page.waitForTimeout(1000);
    const places = await page.evaluate(
      () => (window as unknown as { places_: Record<string, string[]> }).places_,
    );
    for (const s of PLACES) expect(places[s], `${url}: ${s}`).toHaveLength(1);
    expect(await frameOf(), url).toEqual(options);
  }
});

test('«Acceso»: invite into a new list, see what it did, and remove a person writing their email', async ({
  page,
}) => {
  // Never the browser's confirm or prompt.
  const browserDialogs: string[] = [];
  page.on('dialog', (d) => {
    browserDialogs.push(d.type());
    void d.dismiss();
  });
  await signIn(page);
  await page.goto('/admin/access');
  await expect(page.getByText(/Solo las cuentas invitadas: 3 en 2 listas/)).toBeVisible();
  const button = page.getByRole('button', { name: 'Invitar', exact: true });
  const boxes = await boxesWhile(page, ['form button[type="submit"]', 'main h3'], async () => {
    // As Gmail copies them: only the emails between < > are sent.
    await page
      .getByLabel('Correos @ug.uchile.cl')
      .fill(
        'Rosa Díaz <Rosa.Diaz@ug.uchile.cl>, ana.perez@ug.uchile.cl\nAlguien <alguien@gmail.com>',
      );
    await expect(page.getByText('3 correos (3 palabras no son correos)')).toBeVisible();
    await page.getByLabel('Nombre de la lista nueva').fill('Medicina 2027');
  });
  expect(boxes['form button[type="submit"]']).toHaveLength(1);
  await button.click();
  const result = page.getByRole('dialog', { name: 'Invitaciones a «Medicina 2027»' });
  await expect(result).toContainText('1 persona invitada, 1 ya estaba y 1 correo rechazado.');
  await expect(result).toContainText('alguien@gmail.com · no es @ug.uchile.cl');
  await expect(result).not.toContainText('Díaz');
  await expect(result).not.toContainText('Alguien');
  await result.getByRole('button', { name: 'Listo' }).click();
  const list = page.getByRole('article', { name: 'Lista Medicina 2027' });
  await expect(list).toContainText('rosa.diaz@ug.uchile.cl');

  await list.getByRole('button', { name: 'Sacar a rosa.diaz@ug.uchile.cl' }).click();
  const remove = page.getByRole('dialog', { name: 'Sacar a rosa.diaz@ug.uchile.cl' });
  const go = remove.getByRole('button', { name: 'Sacar', exact: true });
  await expect(go).toBeDisabled();
  await remove.getByLabel(/Para confirmar/).fill('rosa.diaz@ug.uchile.cl');
  await go.click();
  const done = page.getByRole('dialog', { name: 'Listo' });
  await expect(done).toContainText('1 invitación sacada y 1 sesión cerrada.');
  await done.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('article', { name: 'Lista Medicina 2027' })).toHaveCount(0);

  const team = page.getByRole('article', { name: 'Lista Equipo' });
  await expect(team.getByRole('button', { name: 'Sacar la lista' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Lista: / }).click();
  await page.getByRole('menuitemradio', { name: 'Equipo' }).click();
  await page.getByLabel('Correos @ug.uchile.cl').fill('ayudante@ug.uchile.cl');
  await button.click();
  const more = page.getByRole('dialog', { name: 'Invitaciones a «Equipo»' });
  await expect(more).toContainText('1 persona invitada.');
  await more.getByRole('button', { name: 'Listo' }).click();
  await team.getByRole('button', { name: 'Sacar la lista' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sacar la lista «Equipo»' });
  await expect(dialog).toContainText('Se borra 1 invitación y se cierran sus sesiones');
  await dialog.getByLabel(/Para confirmar/).fill('Equipo');
  await dialog.getByRole('button', { name: 'Sacar la lista' }).click();
  const gone = page.getByRole('dialog', { name: 'Listo' });
  await expect(gone).toContainText('Salieron (1)');
  await expect(gone).toContainText('Se mantuvo (1) · es administrador');
  expect(browserDialogs).toEqual([]);
});

test('«Acceso»: move people to a new list and undo it, without anything moving on the page', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/admin/access');
  const bar = page.getByRole('region', { name: 'Mover a otra lista' });
  const move = bar.getByRole('button', { name: 'Mover', exact: true });
  await expect(move).toBeDisabled();
  const boxes = await boxesWhile(page, ['main h4', 'main article'], async () => {
    await page.getByRole('checkbox', { name: 'Elegir a todos en Curso de prueba' }).check();
    await expect(bar).toContainText('2 personas elegidas');
    await page.getByRole('checkbox', { name: 'Elegir a luis.soto@ug.uchile.cl' }).uncheck();
    await expect(bar).toContainText('1 persona elegida');
    await bar.getByRole('button', { name: /^Lista de destino/ }).click();
    await page.getByRole('menuitemradio', { name: 'Lista nueva' }).click();
    await bar.getByLabel('Nombre de la nueva lista de destino').fill('Ayudantes');
  });
  expect(boxes['main h4']).toHaveLength(1);
  expect(boxes['main article']).toHaveLength(1);
  await move.click();
  await expect(page.getByText('1 persona pasó a «Ayudantes».')).toBeVisible();
  const helpers = page.getByRole('article', { name: 'Lista Ayudantes' });
  await expect(helpers).toContainText('ana.perez@ug.uchile.cl');
  await expect(page.getByRole('article', { name: 'Lista Curso de prueba' })).toContainText(
    '1 invitado',
  );
  await bar.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText('Deshecho: 1 persona volvió a su lista.')).toBeVisible();
  await expect(helpers).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Lista Curso de prueba' })).toContainText(
    '2 invitados',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('«Acceso»: the site owner names an administrator and removes them, with popups of their own', async ({
  page,
}) => {
  const browserDialogs: string[] = [];
  page.on('dialog', (d) => {
    browserDialogs.push(d.type());
    void d.dismiss();
  });
  await signIn(page);
  await page.goto('/admin/access');
  const course = page.getByRole('article', { name: 'Lista Curso de prueba' });
  const name = course.getByRole('button', { name: 'Hacer administrador a ana.perez@ug.uchile.cl' });
  await expect(name).toBeVisible();
  // The demo's user is the site owner: their own row says so, without buttons.
  const team = page.getByRole('article', { name: 'Lista Equipo' });
  await expect(team.getByText('Dueño', { exact: true })).toBeVisible();
  await expect(team.getByRole('button', { name: /administrador a / })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await name.click();
  const dialog = page.getByRole('dialog', { name: 'Hacer administrador a ana.perez@ug.uchile.cl' });
  const go = dialog.getByRole('button', { name: 'Hacer administrador', exact: true });
  await expect(go).toBeDisabled();
  await dialog.getByLabel(/Para confirmar/).fill('Ana.Perez@ug.uchile.cl');
  await go.click();
  const done = page.getByRole('dialog', { name: 'Listo' });
  await expect(done).toContainText('ana.perez@ug.uchile.cl ya es administrador.');
  await done.getByRole('button', { name: 'Listo' }).click();
  await expect(course.getByText('Administrador', { exact: true })).toBeVisible();
  await expect(course.getByRole('button', { name: 'Sacar a ana.perez@ug.uchile.cl' })).toHaveCount(
    0,
  );

  await course
    .getByRole('button', { name: 'Quitar administrador a ana.perez@ug.uchile.cl' })
    .click();
  const remove = page.getByRole('dialog', {
    name: 'Quitar administrador a ana.perez@ug.uchile.cl',
  });
  await expect(remove).toContainText('Deja de poder cambiar cosas de inmediato');
  await expect(remove).toContainText('hasta un minuto');
  await remove.getByLabel(/Para confirmar/).fill('ana.perez@ug.uchile.cl');
  await remove.getByRole('button', { name: 'Quitar administrador', exact: true }).click();
  const gone = page.getByRole('dialog', { name: 'Listo' });
  await expect(gone).toContainText('ana.perez@ug.uchile.cl ya no es administrador.');
  await gone.getByRole('button', { name: 'Listo' }).click();
  await expect(
    course.getByRole('button', { name: 'Sacar a ana.perez@ug.uchile.cl' }),
  ).toBeVisible();
  expect(browserDialogs).toEqual([]);
});

test('«Acceso»: another administrator uses it, without naming or removing administrators', async ({
  page,
}) => {
  await page.addInitScript(() => window.localStorage.setItem('qv-demo-role', 'admin'));
  await signIn(page);
  await page.goto('/admin/access');
  await expect(page.getByRole('button', { name: 'Sacar a ana.perez@ug.uchile.cl' })).toBeVisible();
  await expect(page.getByRole('button', { name: /administrador a / })).toHaveCount(0);
});

test('«Fuera del sitio»: what is off now and the record, only to look at', async ({ page }) => {
  await signIn(page);
  await page.goto('/admin/unpublished');
  const now = page.getByRole('region', { name: 'Ahora fuera del sitio' });
  await expect(now.getByRole('listitem')).toHaveCount(2);
  await expect(now).toContainText('Figura con un error');
  await expect(now).toContainText('Imagen de prueba que se sacó');
  await expect(now.getByText('Fuera del sitio', { exact: true })).toHaveCount(2);
  const log = page.getByRole('region', { name: 'Registro' });
  await expect(log.getByRole('listitem')).toHaveCount(3);
  await expect(log).toContainText('Volvió al sitio');
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
});

test('«Uso»: a day shows its data beside its column, or on a phone in a strip above the bars, moving nothing', async ({
  page,
  isMobile,
}) => {
  await signIn(page);
  await page.goto('/admin/usage');
  const chart = page.getByRole('list', { name: 'Alumnos activos, por día' });
  const days = chart.getByRole('button');
  await expect(days.first()).toBeVisible();
  const middle = days.nth(Math.floor((await days.count()) / 2));
  const when = ((await middle.textContent()) ?? '').split(':')[0]!;
  const strip = page.locator('[data-chart-tip="strip"]');
  const box = page.locator('[data-chart-tip="box"]');
  const bars = 'ol[aria-label="Alumnos activos, por día"]';
  // A hidden element measures 0 × 0 wherever the page scrolled: the strip only counts where it shows.
  const FIXED = isMobile ? ['[data-chart-tip="strip"]', bars] : [bars];
  const boxes = await boxesWhile(page, FIXED, async () => {
    await (isMobile ? middle.tap() : middle.click());
    await expect(middle).toHaveClass(/bg-brand-soft/);
  });
  for (const s of FIXED) expect(boxes[s], s).toHaveLength(1);
  if (!isMobile) {
    await expect(strip).toBeHidden();
    await expect(box).toBeVisible();
    await expect(box).toContainText(when);
    return;
  }
  await expect(box).toBeHidden();
  await expect(strip).toContainText(when);
  const s = (await strip.boundingBox())!;
  expect(s.y + s.height).toBeLessThanOrEqual((await chart.boundingBox())!.y);
  await page.getByRole('heading', { level: 2, name: 'Uso' }).tap();
  await expect(strip).toBeEmpty();
  expect((await strip.boundingBox())!.height).toBe(s.height);
});
