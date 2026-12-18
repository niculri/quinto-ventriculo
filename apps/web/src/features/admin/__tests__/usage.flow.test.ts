// Tests «Uso» in the administration panel: exact figures from 0 up, the most used, activation and invited.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FEW } from '@qv/schema';
import type { UsageFigures, UsageReport } from '@qv/schema';
import { ApiRequestError } from '../../../shared/lib/api';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { renderApp } from '../../../test/render';
import { searchContext } from '../../search/model/results';
import { localAdminRepository } from '../api/repository';

const admin = () => localAdminRepository({ admin: true, email: 'dueno@ug.uchile.cl' });

const f = (active: UsageFigures['activeStudents'], answers: UsageFigures['ankiAnswers']) => ({
  activeStudents: active,
  newStudents: 0,
  ankiAnswers: answers,
  newCards: 2,
  roundsStarted: 7,
  roundsFinished: 5,
});
const day = (i: number) => new Date(Date.UTC(2026, 9, 11 + i)).toISOString().slice(0, 10);

const REPORT: UsageReport = {
  generatedAt: '2026-11-09T15:00:00.000Z',
  today: '2026-11-09',
  timeZone: 'America/Santiago',
  totals: { today: f(3, 4), last7: f(8, 412), last30: f(23, 3210) },
  days: Array.from({ length: 30 }, (_, i) => ({ day: day(i), ...f(i % 2 ? 6 : 1, 50) })),
  weeks: Array.from({ length: 12 }, (_, i) => ({ week: day(i), ...f(9, 300) })),
  decks: [],
  quizzes: [{ quizId: 'practica-biocel', students: 6, roundsStarted: 9, roundsFinished: 1 }],
  courses: [
    {
      courseId: 'biologia-celular',
      students: 12,
      ankiAnswers: 900,
      newCards: 100,
      roundsStarted: 9,
      roundsFinished: 4,
    },
  ],
  assessments: [
    {
      assessmentId: 'biologia-celular/certamen-2',
      courseId: 'biologia-celular',
      students: 12,
      ankiAnswers: 900,
      newCards: 100,
      roundsStarted: 9,
      roundsFinished: 4,
    },
  ],
  invited: { signedIn: 30, never: 2 },
  activation: { eligible: 20, activated: 15, notActivated: 5, percent: 75 },
  opens: null,
  atlas: {
    last7: { searches: 14, platesOpened: 31, students: 3 },
    last30: { searches: 52, platesOpened: 1240, students: 9 },
  },
  activity: null,
  opensStatus: 'not_configured',
  workerRequests: null,
};

describe('«Uso»', () => {
  it('the totals, exact also from 1 to 4, and that the opens are not configured', async () => {
    renderApp('/admin/usage', { admin: admin(), api: fakeApi({ usage: async () => REPORT }) });
    expect(await screen.findByRole('heading', { level: 2, name: 'Uso' })).toBeInTheDocument();
    await screen.findByText('3.210');
    const active = screen.getByRole('row', { name: /Alumnos activos/ });
    expect(
      within(active)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['3', '8', '23']);
    const answers = screen.getByRole('row', { name: /Respuestas de Anki/ });
    expect(
      within(answers)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['4', '412', '3.210']);
    expect(
      screen.getByText('Las aperturas y las búsquedas no están configuradas en este sitio.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Lo más abierto')).toBeNull();
    expect(screen.getByRole('link', { name: /Visitas y páginas en Cloudflare/ })).toHaveAttribute(
      'href',
      'https://dash.cloudflare.com/?to=/:account/web-analytics',
    );
  });

  it('the most used, with links; by course and assessment; activation and invited', async () => {
    renderApp('/admin/usage', { admin: admin(), api: fakeApi({ usage: async () => REPORT }) });
    const tests = await screen.findByRole('table', { name: 'Tests' });
    const link = within(tests).getByRole('link', { name: 'Práctica de Biocel' });
    expect(link).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular/tests/certamen-2/practica',
    );
    expect(screen.getByText('Ningún mazo estudiado.')).toBeInTheDocument();
    const courses = screen.getByRole('table', { name: 'Ramos y certámenes' });
    expect(within(courses).getByRole('link', { name: 'Biología celular' })).toBeInTheDocument();
    expect(within(courses).getByRole('link', { name: 'Certamen 2' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular#certamen-2',
    );
    expect(screen.getByText('75 %')).toBeInTheDocument();
    const invited = screen.getByRole('region', { name: 'Invitados' });
    expect(invited).toHaveTextContent('Entraron alguna vez30');
    expect(invited).toHaveTextContent('Nunca entraron2');
  });

  it('with the site open to the domain, the accounts instead of the invited', async () => {
    const repo = localAdminRepository({
      admin: true,
      email: 'demo@ug.uchile.cl',
      openToDomain: true,
      accountsWithoutInvite: [
        { email: 'suelta@ug.uchile.cl', createdAt: '2026-11-02T10:00:00.000Z', lastSeenAt: null },
      ],
      blocked: [
        {
          email: 'bloqueada@ug.uchile.cl',
          reason: null,
          blockedBy: 'demo@ug.uchile.cl',
          blockedAt: '2026-11-20T12:00:00.000Z',
          hasAccount: true,
        },
        {
          email: 'ana.perez@ug.uchile.cl',
          reason: null,
          blockedBy: 'demo@ug.uchile.cl',
          blockedAt: '2026-11-20T12:00:00.000Z',
          hasAccount: true,
        },
      ],
    });
    renderApp('/admin/usage', { admin: repo, api: fakeApi({ usage: async () => REPORT }) });
    const accounts = await screen.findByRole('region', { name: 'Cuentas' });
    expect(accounts).toHaveTextContent('Cuentas creadas4');
    expect(accounts).toHaveTextContent('Nuevas en 30 días0');
    expect(screen.queryByRole('region', { name: 'Invitados' })).toBeNull();
  });

  it('the atlas: searches, plates opened and different students in 7 and 30 days; dashes without them', async () => {
    const cells = (name: RegExp) =>
      within(within(screen.getByRole('table', { name: 'Atlas' })).getByRole('row', { name }))
        .getAllByRole('cell')
        .map((c) => c.textContent)
        .slice(0, 2);
    const { unmount } = renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => REPORT }),
    });
    await screen.findByRole('table', { name: 'Atlas' });
    expect(cells(/^Búsquedas/)).toEqual(['14', '52']);
    expect(cells(/Láminas abiertas/)).toEqual(['31', '1.240']);
    expect(cells(/Alumnos distintos/)).toEqual(['3', '9']);
    unmount();
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => ({ ...REPORT, atlas: null }) }),
    });
    await screen.findByRole('table', { name: 'Atlas' });
    expect(cells(/Láminas abiertas/)).toEqual(['—', '—']);
  });

  it('when «Acceso» does not arrive, the page says so and tries again', async () => {
    const repo = admin();
    let fail = true;
    const accessReport = () => (fail ? Promise.reject(new Error('offline')) : repo.accessReport());
    renderApp('/admin/usage', {
      admin: { ...repo, accessReport },
      api: fakeApi({ usage: async () => REPORT }),
    });
    const retry = await screen.findByRole('button', { name: /Reintentar|Intentar de nuevo/ });
    fail = false;
    retry.click();
    expect(await screen.findByRole('region', { name: 'Invitados' })).toBeInTheDocument();
  });

  it('a report of an older database: «menos de 5» for students, «—» for the rest and the activation', async () => {
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({
        usage: async () => ({
          ...REPORT,
          totals: { ...REPORT.totals, today: f(FEW, FEW) },
          activation: { eligible: 7, activated: null, notActivated: null, percent: null },
        }),
      }),
    });
    const activation = await screen.findByRole('region', { name: 'Activación' });
    await waitFor(() => expect(activation).toHaveTextContent('Cuentas con 7 días o más7'));
    expect(activation).toHaveTextContent('Respondieron a tiempo—');
    expect(activation).toHaveTextContent('No respondieron a tiempo—');
    expect(within(activation).queryByText(/%/)).toBeNull();
    const active = screen.getByRole('row', { name: /Alumnos activos/ });
    expect(within(active).getAllByRole('cell')[0]).toHaveTextContent('menos de 5');
    expect(
      within(screen.getByRole('row', { name: /Respuestas de Anki/ })).getAllByRole('cell')[0],
    ).toHaveTextContent('—');
  });

  it('the chart: by day or by week, and the opens when there are', async () => {
    const opens: UsageReport['opens'] = {
      totals: {
        today: { notes: FEW, decks: FEW, quizzes: FEW, searches: FEW },
        last7: { notes: 40, decks: 12, quizzes: FEW, searches: 9 },
        last30: { notes: 120, decks: 33, quizzes: 7, searches: 20 },
      },
      days: REPORT.days.map((d) => ({ day: d.day, notes: 4, decks: 0, quizzes: 0, searches: 1 })),
      top: [{ kind: 'note', id: '11-traduccion', opens: 25 }],
      searches: [{ context: 'note', count: 14 }],
    };
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => ({ ...REPORT, opens, opensStatus: 'ok' }) }),
    });
    const chart = await screen.findByRole('list', { name: 'Alumnos activos, por día' });
    expect(await within(chart).findAllByRole('listitem')).toHaveLength(30);
    expect(within(chart).getAllByRole('listitem')[0]).toHaveTextContent(/: 1 alumno activo;/);
    await userEvent.click(screen.getByRole('button', { name: 'Periodo: Últimos 30 días' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Últimas 12 semanas' }));
    expect(
      within(await screen.findByRole('list', { name: 'Alumnos activos, por semana' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(12);
    await userEvent.click(screen.getByRole('button', { name: 'Cifra: Alumnos activos' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Apuntes abiertos' }));
    expect(
      await screen.findByRole('list', { name: 'Apuntes abiertos, por día' }),
    ).toBeInTheDocument();
    const top = screen.getByRole('table', { name: 'Lo más abierto' });
    expect(within(top).getByRole('link', { name: 'Traducción' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular/notes/11-traduccion',
    );
    expect(screen.getByRole('table', { name: /Búsquedas/ })).toHaveTextContent('Un apunte14');
  });

  it('a student gets «no existe», and the API is not asked', async () => {
    let asked = 0;
    renderApp('/admin/usage', {
      api: fakeApi({
        usage: async () => {
          asked += 1;
          return REPORT;
        },
      }),
    });
    expect(
      await screen.findByRole('heading', { name: /no aparece ni en el Netter/ }),
    ).toBeInTheDocument();
    await waitFor(() => expect(asked).toBe(0));
  });

  it('the kind of page of a search', () => {
    expect(searchContext('/home')).toBe('home');
    expect(searchContext('/search')).toBe('search');
    expect(searchContext('/semesters/2/courses/biologia-celular/notes/11-traduccion')).toBe('note');
    expect(searchContext('/semesters/2/courses/biologia-celular/anki/certamen-2/study')).toBe(
      'deck',
    );
    expect(
      searchContext('/semesters/2/courses/biologia-celular/tests/certamen-2/practica/pautas'),
    ).toBe('quiz');
    expect(searchContext('/semesters/2/courses/biologia-celular')).toBe('course');
    expect(
      searchContext('/semesters/2/courses/biologia-celular/assessments/certamen-2/tests'),
    ).toBe('course');
    expect(searchContext('/admin/usage')).toBe('other');
  });
  it('«Pedidos al Worker» adds up the 30 UTC days against the 10.000.000 a month, today first, and marks it near them', async () => {
    const month = (today: number) =>
      Array.from({ length: 30 }, (_, i) => ({
        day: new Date(Date.UTC(2026, 9, 25 + i)).toISOString().slice(0, 10),
        requests: i === 29 ? today : i === 28 ? 120 : 0,
      }));
    const view = renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => ({ ...REPORT, workerRequests: month(850) }) }),
    });
    const table = await screen.findByRole('table', { name: 'Pedidos al Worker' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(30);
    expect(rows[0]!.textContent).toBe('Hoy, hasta ahora850');
    expect(rows[1]!.textContent).toBe('dom, 22 nov120');
    expect(rows[29]!.textContent).toBe('dom, 25 oct0');
    const total = screen.getByText('Últimos 30 días: 970 de 10.000.000 (menos de 1 %)');
    expect(total).not.toHaveClass('font-semibold');
    view.unmount();
    const busy = renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => ({ ...REPORT, workerRequests: month(8_499_880) }) }),
    });
    expect(await screen.findByText('Últimos 30 días: 8.500.000 de 10.000.000 (85 %)')).toHaveClass(
      'font-semibold',
    );
    busy.unmount();
    renderApp('/admin/usage', { admin: admin(), api: fakeApi({ usage: async () => REPORT }) });
    expect(
      await screen.findByText('No se pudieron leer los pedidos. Intenta de nuevo en un rato.'),
    ).toBeInTheDocument();
  });

  it('when the report or the catalog does not come, «Reintentar» asks for both again', async () => {
    let fails = true;
    const usage = vi.fn(async () => REPORT);
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({
        usage,
        catalog: async () => {
          if (fails) throw new ApiRequestError(503, 'unavailable', 'Sin conexión de prueba.');
          return CATALOG;
        },
      }),
    });
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    expect(screen.getByText('Sin conexión de prueba.')).toBeInTheDocument();
    const before = usage.mock.calls.length;
    fails = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('region', { name: 'Pedidos al Worker' })).toBeInTheDocument();
    expect(usage.mock.calls.length).toBeGreaterThan(before);
  });

  it('«Recalcular» spins while it computes, disables itself, and then shows the new figures', async () => {
    let finish: (report: UsageReport) => void = () => undefined;
    const refreshUsage = vi.fn(
      () =>
        new Promise<UsageReport>((resolve) => {
          finish = resolve;
        }),
    );
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => REPORT, refreshUsage }),
    });
    await screen.findByText('3.210');
    const button = screen.getByRole('button', { name: 'Recalcular' });
    expect(button.querySelector('svg')).not.toHaveClass('motion-safe:animate-spin');
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(button.querySelector('svg')).toHaveClass('motion-safe:animate-spin');
    finish({ ...REPORT, totals: { ...REPORT.totals, last30: f(23, 7777) } });
    expect(await screen.findByText('7.777')).toBeInTheDocument();
    expect(screen.queryByText('3.210')).toBeNull();
    expect(button).toBeEnabled();
    expect(refreshUsage).toHaveBeenCalledTimes(1);
  });

  it('when «Recalcular» fails the page says so and keeps the figures it had', async () => {
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({
        usage: async () => REPORT,
        refreshUsage: async () => {
          throw new ApiRequestError(503, 'unavailable', 'Sin conexión de prueba.');
        },
      }),
    });
    await screen.findByText('3.210');
    await userEvent.click(screen.getByRole('button', { name: 'Recalcular' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron recalcular las cifras. Intenta de nuevo en un rato.',
    );
    expect(screen.getByText('3.210')).toBeInTheDocument();
  });
});
