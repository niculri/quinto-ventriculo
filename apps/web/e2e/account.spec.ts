// E2e tests of the account: /privacy and /terms without a session, the terms' popup on entering, downloading one's
// data and deleting the account.
import { readFile } from 'node:fs/promises';
import { expect, test } from './test';
import type { Page } from '@playwright/test';
import { LEGAL_VERSIONS } from '@qv/schema';
import { signIn } from './helpers';

const fitsTheWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('without a session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('the landing page links the terms and the privacy policy, which open without a session', async ({
    page,
  }) => {
    await page.goto('/');
    const legal = page.getByRole('navigation', { name: 'Textos legales' });
    await legal.getByRole('link', { name: 'Privacidad' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Política de privacidad' }),
    ).toBeVisible();
    await expect(page.getByText(`Versión ${LEGAL_VERSIONS.privacy.version} ·`)).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '9. Cuánto tiempo los guardamos' }),
    ).toBeVisible();
    expect(await fitsTheWidth(page)).toBe(true);

    await page
      .getByRole('navigation', { name: 'Textos legales' })
      .getByRole('link', { name: 'Términos de uso' })
      .click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Términos de uso' })).toBeVisible();
    await expect(page.getByRole('main').getByText(/sin relación oficial/)).toBeVisible();
    expect(await fitsTheWidth(page)).toBe(true);
    const asked: string[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.startsWith('/api/')) asked.push(r.url());
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Términos de uso' })).toBeVisible();
    expect(asked).toEqual([]);
  });
});

test.describe('the first time', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('a page failure carries the account only once the policy in force is accepted, and not after signing out', async ({
    page,
  }) => {
    const reported = async (message: string) => {
      const [request] = await Promise.all([
        page.waitForRequest((r) => new URL(r.url()).pathname === '/api/client-error'),
        page.evaluate((m) => {
          (
            window as unknown as { __qvReportError: (k: string, m: string) => void }
          ).__qvReportError('render', m);
        }, message),
      ]);
      return request.headers().authorization ?? null;
    };
    await page.goto('/');
    await page.getByRole('button', { name: 'Entrar con Google' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Antes de entrar' });
    await expect(dialog).toBeVisible();
    expect(await reported('antes de aceptar')).toBeNull();
    await dialog.getByRole('button', { name: 'Acepto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
    expect(await reported('después de aceptar')).toBe('Bearer demo-local');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
    expect(await reported('al volver')).toBe('Bearer demo-local');
    await page.getByRole('button', { name: /tu cuenta$/i }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/$/);
    expect(await reported('después de salir')).toBeNull();
  });

  test('the popup comes once, nothing of the material is behind it, and «Acepto» lets in', async ({
    page,
  }) => {
    const material: string[] = [];
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith('/api/') && path !== '/api/health') material.push(path);
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Entrar con Google' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Antes de entrar' });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toHaveCount(0);
    expect(material).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);

    const [terms] = await Promise.all([
      page.context().waitForEvent('page'),
      dialog.getByRole('link', { name: 'Términos de uso' }).click(),
    ]);
    await expect(terms.getByRole('heading', { level: 1, name: 'Términos de uso' })).toBeVisible();
    await terms.close();
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Acepto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('a new privacy policy', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('is asked again on entering, and nothing of the usage is kept until it is accepted', async ({
    page,
  }) => {
    const before = JSON.stringify({
      accepted: {
        terms: LEGAL_VERSIONS.terms.version,
        privacy: String(Number(LEGAL_VERSIONS.privacy.version) - 1),
        acceptedAt: '2026-11-08T12:00:00.000Z',
      },
      deletion: null,
    });
    await page.addInitScript((value) => {
      if (!window.localStorage.getItem('qv-demo-account')) {
        window.localStorage.setItem('qv-demo-account', value);
      }
    }, before);
    const hideAndRead = () =>
      page.evaluate(async () => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 300));
        return window.localStorage.getItem('qv-demo-activity');
      });
    await page.goto('/');
    await page.getByRole('button', { name: 'Entrar con Google' }).first().click();
    const dialog = page.getByRole('dialog', {
      name: 'Cambiaron los términos o la política de privacidad',
    });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toHaveCount(0);
    expect(await hideAndRead()).toBeNull();
    await page.reload();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Acepto' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
    const kept = JSON.parse((await hideAndRead()) ?? '[]') as { kind: string; path?: string }[];
    expect(kept).toContainEqual(expect.objectContaining({ kind: 'page_view', path: '/home' }));

    await page.goto('/privacy');
    await expect(page.getByText(`Versión ${LEGAL_VERSIONS.privacy.version} ·`)).toBeVisible();
    await expect(page.getByRole('main').getByText('Cómo usas el sitio.')).toBeVisible();
  });
});

test('«Descargar mis datos» saves a JSON file with the account', async ({ page }) => {
  await signIn(page);
  await page.goto('/settings/account');
  await expect(page.getByText(/^Aceptaste los términos de uso/)).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar mis datos' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^el-quinto-ventriculo-mis-datos-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const data = JSON.parse(await readFile(await download.path(), 'utf8')) as {
    site: string;
    account: { email: string };
  };
  expect(data).toMatchObject({
    site: 'El Quinto Ventrículo',
    account: { email: 'demo@ug.uchile.cl' },
  });
});

test('«Eliminar mi cuenta»: the email, until when, out; entering again cancels it and says so', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/settings/account');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Eliminar mi cuenta' });
  const confirm = dialog.getByRole('button', { name: 'Eliminar mi cuenta' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Para confirmar, escribe tu correo/).fill('demo@ug.uchile.cl');
  await confirm.click();
  const done = page.getByRole('dialog', { name: 'Pediste eliminar tu cuenta' });
  await expect(done).toContainText(/Tu cuenta se borrará el \d+ de \w+ de \d{4} a las \d{2}:\d{2}/);
  await done.getByRole('button', { name: 'Entendido' }).click();
  await expect(page).toHaveURL(/\/\?notice=deletion$/);
  await expect(
    page.getByRole('status').filter({ hasText: 'Tu cuenta se eliminará' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Entrar con Google' }).first().click();
  const cancelled = page.getByRole('dialog', { name: 'Se canceló la eliminación de tu cuenta' });
  await expect(cancelled).toBeVisible();
  await cancelled.getByRole('button', { name: 'Entendido' }).click();
  await expect(cancelled).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /^Hola/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
