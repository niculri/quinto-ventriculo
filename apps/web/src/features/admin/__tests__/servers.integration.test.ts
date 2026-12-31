// Tests «Servidores» and «Día por día» of «Uso»: the period, each panel's figures and the figure chosen.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DailyFigures, ServersReport, UsageReport } from '@qv/schema';
import { fakeApi } from '../../../test/fakes/api';
import { serversReport } from '../../../test/fixtures/serversReport';
import { activityOf, emptyReport } from '../../../test/fixtures/usageReport';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../api/repository';

const DAYS = ['2026-12-26', '2026-12-27'];
const activity = activityOf({
  days: DAYS.map((day, i) => ({
    day,
    dau: 4 + 2 * i,
    wau: 9,
    mau: 9,
    newStudents: 0,
    pageViews: 0,
    studyMinutes: 0,
    readingMinutes: 0,
    events: 0,
  })),
});
const daily = (day: string, accounts: number): DailyFigures => ({
  day,
  accounts,
  studying: 0,
  cards: 0,
  newCards: 0,
  quizAnswers: 0,
  roundsStarted: 0,
  roundsFinished: 0,
  plates: 0,
  atlasSearches: 0,
  reports: 0,
  notes: 0,
  decks: 0,
  quizzes: 0,
  searches: 0,
  errors: 0,
});

function open(report: Partial<UsageReport>, servers = async () => serversReport()) {
  const asked = vi.fn(servers);
  renderApp('/admin/usage', {
    admin: localAdminRepository({ admin: true, email: 'dueno@ug.uchile.cl' }),
    api: fakeApi({ usage: async () => emptyReport({ activity, ...report }), servers: asked }),
  });
  return asked;
}
const region = (name: string) => screen.findByRole('region', { name });
const figure = (panel: HTMLElement, label: string) =>
  within(panel).getAllByText(label)[0]!.nextSibling;

describe('«Día por día»', () => {
  it('starts with the users connected, and the list changes the figure', async () => {
    open({ daily: [daily('2026-12-27', 3)] });
    const panel = await region('Usuarios conectados');
    expect(figure(panel, 'Hoy')).toHaveTextContent('6');
    expect(figure(panel, 'Promedio')).toHaveTextContent('5');
    await userEvent.click(within(panel).getByRole('button', { name: /Qué mostrar/ }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Cuentas nuevas' }));
    const accounts = await region('Cuentas nuevas');
    expect(figure(accounts, 'Hoy')).toHaveTextContent('3');
    expect(figure(accounts, 'Promedio')).toHaveTextContent('1,5');
    await userEvent.click(screen.getByRole('button', { name: 'Últimos 90 días' }));
    expect(figure(accounts, 'Día más alto')).toHaveTextContent('3');
  });

  it('without the figures by day, only offers what the activity knows', async () => {
    open({ daily: null });
    const panel = await region('Usuarios conectados');
    await userEvent.click(within(panel).getByRole('button', { name: /Qué mostrar/ }));
    expect(await screen.findAllByRole('menuitemradio')).toHaveLength(4);
  });
});

describe('«Servidores»', () => {
  it('each part with its figures, and another period on a click', async () => {
    const asked = open({});
    const site = await region('Pedidos al sitio');
    expect(await within(site).findByText('1.500')).toBeInTheDocument();
    expect(figure(site, 'Datos enviados')).toHaveTextContent('3 GB');
    const state = await region('Estado');
    expect(figure(state, 'Última copia de las bases')).toHaveTextContent('hace 5 h');
    expect(figure(state, 'Últimas actualizaciones')).toHaveTextContent('hace 1 día');
    expect(figure(await region('API'), 'Lentas')).toHaveTextContent('101 ms');
    expect(figure(await region('Máquina de la API'), 'Pico')).toHaveTextContent('27 %');
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(asked).toHaveBeenCalledTimes(2);
    expect(figure(await region('Base de datos'), 'Memoria libre')).toHaveTextContent('580 MB');
    expect(within(await region('Qué se le pide a la API')).getAllByRole('listitem')).toHaveLength(
      3,
    );
    await userEvent.click(screen.getByRole('button', { name: '30 días' }));
    expect(asked.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['day', 'day', 'month']);
  });

  it('a part that could not be read says so, and one still without figures too', async () => {
    const nothing: Partial<ServersReport> = {
      site: { requests: [null, null], bytes: [null, null], errorRate: [null, null] },
      machine: { ...serversReport().machine!, daysUnpatched: [2, 2] },
      database: null,
      version: null,
    };
    const api = serversReport().api!;
    open({}, async () =>
      serversReport({ ...nothing, api: { ...api, total: { ...api.total, errors: 2 } } }),
    );
    const site = await region('Pedidos al sitio');
    expect(await within(site).findByText(/Todavía no hay datos/)).toBeInTheDocument();
    expect(await region('Base de datos')).toHaveTextContent('No se pudieron leer estos datos');
    const state = await region('Estado');
    expect(figure(state, 'Versión de la API')).toHaveTextContent('—');
    expect(figure(state, 'Últimas actualizaciones')).toHaveTextContent('hace 2 días');
    expect(figure(await region('API'), 'Fallas')).toHaveClass('text-danger');
  });

  it('while they come each panel is there, and when they do not, «Reintentar»', async () => {
    let fails = true;
    const asked = open({}, () =>
      fails ? Promise.reject(new Error('down')) : Promise.resolve(serversReport()),
    );
    expect(await region('Estado')).toHaveTextContent('—');
    expect(await region('Base de datos')).toHaveTextContent('Cargando');
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    fails = false;
    await userEvent.click(retry);
    expect(await within(await region('Estado')).findByText('100 %')).toBeInTheDocument();
    expect(asked.mock.calls.length).toBeGreaterThan(1);
  });
});
