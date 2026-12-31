// Tests the «Uso» dashboard: the key figures, the framed panels, the period switch and the errors from their report.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { ActivityDay, ClientErrorGroup, UsageFigures, UsageReport } from '@qv/schema';
import { fakeApi } from '../../../test/fakes/api';
import { renderApp } from '../../../test/render';
import { localAdminRepository } from '../api/repository';

const admin = () => localAdminRepository({ admin: true, email: 'dueno@ug.uchile.cl' });

const figures: UsageFigures = {
  activeStudents: 9,
  newStudents: 2,
  ankiAnswers: 1500,
  newCards: 300,
  roundsStarted: 4,
  roundsFinished: 3,
};
const date = (i: number) => new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
const activityDay = (i: number): ActivityDay => ({
  day: date(i),
  dau: i === 89 ? 12 : 6,
  wau: 20,
  mau: 40,
  newStudents: 1,
  pageViews: 100,
  studyMinutes: 60,
  readingMinutes: 30,
  events: 400,
});

const REPORT: UsageReport = {
  generatedAt: '2026-11-29T15:00:00.000Z',
  today: '2026-11-29',
  timeZone: 'America/Santiago',
  totals: { today: figures, last7: figures, last30: figures },
  days: [],
  weeks: [],
  decks: [],
  quizzes: [],
  courses: [],
  assessments: [],
  invited: { signedIn: 30, never: 10 },
  activation: { eligible: 20, activated: 15, notActivated: 5, percent: 75 },
  opens: null,
  atlas: null,
  activity: {
    days: Array.from({ length: 90 }, (_, i) => activityDay(i)),
    months: [{ month: '2026-11-01', mau: 40, newStudents: 12 }],
    retention: [{ week: '2026-11-02', students: 10, weeks: [6, 4] }],
    devices: [
      { device: 'phone', students: 30, pageViews: 750 },
      { device: 'computer', students: 15, pageViews: 250 },
    ],
    hours: Array.from({ length: 7 }, (_, d) =>
      Array.from({ length: 24 }, (_, h) => (d === 0 && h === 21 ? 9 : 0)),
    ),
    sections: [
      { section: 'anki', pageViews: 500, students: 30 },
      { section: 'notes', pageViews: 200, students: 20 },
    ],
    courses: [{ courseSlug: 'biologia-celular', pageViews: 321, students: 18 }],
    sessions: {
      study: { sessions: 80, minutes: 1800, cards: 4000, students: 25 },
      reading: { sessions: 40, minutes: 900, students: 15 },
    },
    frequency: [
      { days: 1, students: 10 },
      { days: 5, students: 4 },
    ],
  },
  opensStatus: 'not_configured',
  daily: null,
};

const ERROR: ClientErrorGroup = {
  kind: 'render',
  page: '/home',
  message: 'Boom',
  version: 'v1',
  count: 7,
  firstSeen: '2026-11-25T13:00:00.000Z',
  lastSeen: '2026-11-27T17:02:00.000Z',
  os: 'iOS 18',
  browser: 'Safari 18',
  viewport: '390x844',
  phone: true,
  stack: '',
  systems: [],
  browsers: [],
  anonymous: 0,
  people: 2,
  accounts: [],
};

const open = () =>
  renderApp('/admin/usage', {
    admin: admin(),
    api: fakeApi({
      usage: async () => REPORT,
      clientErrors: async () => ({ days: 30, groups: [ERROR], more: false }),
    }),
  });

describe('«Uso» as a dashboard', () => {
  it('the key figures: DAU against a week before, MAU and the errors of 30 days', async () => {
    open();
    expect(await screen.findByText('Activos hoy (DAU)')).toBeInTheDocument();
    const dau = screen.getByText('Activos hoy (DAU)').parentElement!;
    // The label is there while it loads, so the figure is waited for.
    expect(await within(dau).findByText('12')).toBeInTheDocument();
    expect(within(dau).getByText('+100 %')).toBeInTheDocument();
    const errors = screen.getByText('Errores · 30 días').parentElement!;
    expect(await within(errors).findByText('7')).toBeInTheDocument();
  });

  it('each panel is a framed section with its title, and the lists link to their page', async () => {
    open();
    for (const name of [
      'Alumnos activos',
      'Retención por cohorte',
      'Cuándo usan el sitio',
      'Dispositivos',
      'Secciones más usadas',
      'Ramos más visitados',
      'Embudo de entrada',
      'Errores en el navegador',
      'Datos registrados',
    ]) {
      expect(await screen.findByRole('region', { name })).toBeInTheDocument();
    }
    const courses = screen.getByRole('region', { name: 'Ramos más visitados' });
    expect(within(courses).getByRole('link', { name: /Biología celular/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/courses/biologia-celular'),
    );
    const retention = screen.getByRole('region', { name: 'Retención por cohorte' });
    expect(within(retention).getByText('60 %')).toBeInTheDocument();
    const devices = screen.getByRole('region', { name: 'Dispositivos' });
    expect(within(devices).getByText('75 %')).toBeInTheDocument();
  });

  it('the period switch: 30 days by default, 90 on a click', async () => {
    open();
    const last30 = await screen.findByRole('button', { name: 'Últimos 30 días' });
    expect(last30).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Últimos 90 días' }));
    expect(screen.getByRole('button', { name: 'Últimos 90 días' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const label of [
      'Últimos 7 días',
      'Últimos 14 días',
      'Últimos 180 días',
      'Últimos 365 días',
    ]) {
      await userEvent.click(screen.getByRole('button', { name: label }));
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
    }
  });

  it('without the activity, the summary of before with a notice', async () => {
    renderApp('/admin/usage', {
      admin: admin(),
      api: fakeApi({ usage: async () => ({ ...REPORT, activity: null }) }),
    });
    expect(await screen.findByText(/Todavía no se pudo leer la actividad/)).toBeInTheDocument();
    expect(screen.queryByText('Activos hoy (DAU)')).not.toBeInTheDocument();
  });
});
