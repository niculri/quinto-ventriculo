// Tests the dashboard's panels on how the site runs: the errors from the browsers, the events recorded and the requests
// to the Worker against what the plan includes.
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { FEW } from '@qv/schema';
import type { ActivityDay, ClientErrorGroup } from '@qv/schema';
import { activityOf, emptyReport } from '../../../../../test/fixtures/usageReport';
import { ErrorsPanel, IngestPanel, WorkerPanel } from '../OperationsPanels';

const inRouter = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

const group = (over: Partial<ClientErrorGroup>): ClientErrorGroup => ({
  kind: 'render',
  page: '/home',
  message: 'Boom',
  version: 'v1',
  count: 3,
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
  people: 1,
  accounts: [],
  ...over,
});

describe('ErrorsPanel', () => {
  it('while the report comes it says so, and when it fails it says that', () => {
    const { unmount } = inRouter(<ErrorsPanel errors={{ isError: false }} />);
    expect(screen.getByText('Cargando los errores…')).toBeInTheDocument();
    unmount();
    inRouter(<ErrorsPanel errors={{ isError: true }} />);
    expect(screen.getByText('No se pudieron leer los errores.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver todos' })).toBeInTheDocument();
  });

  it('with no errors both figures are 0 and the list says that no page failed', () => {
    inRouter(
      <ErrorsPanel errors={{ isError: false, data: { days: 30, groups: [], more: false } }} />,
    );
    expect(screen.getByText('Errores').nextSibling).toHaveTextContent(/^0$/);
    expect(screen.getByText('Errores').nextSibling).not.toHaveClass('text-danger');
    expect(screen.getByText('Ninguna página falló en los últimos 30 días.')).toBeInTheDocument();
  });

  it('the total in red, the kinds apart and the most repeated first, a message or else the kind', () => {
    const groups = [
      group({ message: 'Boom', count: 3 }),
      group({ kind: 'chunk', page: '/anki', message: '', count: 9 }),
    ];
    inRouter(<ErrorsPanel errors={{ isError: false, data: { days: 30, groups, more: false } }} />);
    expect(screen.getByText('Errores').nextSibling).toHaveTextContent(/^12$/);
    expect(screen.getByText('Errores').nextSibling).toHaveClass('text-danger');
    expect(screen.getByText('Tipos distintos').nextSibling).toHaveTextContent(/^2$/);
    const list = screen.getByRole('list', { name: 'Errores más repetidos' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(first).toHaveTextContent('No cargó un archivo');
    expect(first).toHaveTextContent('No cargó un archivo · /anki9');
    expect(second).toHaveTextContent('Boom');
    expect(second).toHaveTextContent('Una página falló · /home3');
  });
});

const day = (i: number, over: Partial<ActivityDay> = {}): ActivityDay => ({
  day: new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10),
  dau: 1,
  wau: 1,
  mau: 10,
  newStudents: 0,
  pageViews: 0,
  studyMinutes: 0,
  readingMinutes: 0,
  events: 100,
  ...over,
});

describe('IngestPanel', () => {
  it('the events of the last 30 days, the Anki answers and the events for each active student of the month', () => {
    const days = Array.from({ length: 40 }, (_, i) => day(i));
    const report = emptyReport({
      totals: {
        ...emptyReport().totals,
        last30: { ...emptyReport().totals.last30, ankiAnswers: 1234 },
      },
    });
    render(<IngestPanel activity={activityOf({ days })} report={report} />);
    expect(screen.getByText('Eventos · 30 días').nextSibling).toHaveTextContent('3.000');
    expect(screen.getByText('Respuestas de Anki · 30 días').nextSibling).toHaveTextContent('1.234');
    expect(screen.getByText('Eventos por alumno activo · 30 días').nextSibling).toHaveTextContent(
      '300',
    );
    expect(screen.getByRole('img', { name: 'Eventos registrados por día' })).toBeInTheDocument();
  });

  it('answers that are not exact and no active students show a dash instead of a figure', () => {
    const report = emptyReport({
      totals: {
        ...emptyReport().totals,
        last30: { ...emptyReport().totals.last30, ankiAnswers: FEW },
      },
    });
    render(<IngestPanel activity={activityOf({ days: [day(0, { mau: 0 })] })} report={report} />);
    expect(screen.getByText('Respuestas de Anki · 30 días').nextSibling).toHaveTextContent('—');
    expect(screen.getByText('Eventos por alumno activo · 30 días').nextSibling).toHaveTextContent(
      '—',
    );
  });

  it('with no days at all there are no active students either', () => {
    render(<IngestPanel activity={activityOf()} report={emptyReport()} />);
    expect(screen.getByText('Eventos · 30 días').nextSibling).toHaveTextContent(/^0$/);
    expect(screen.getByText('Eventos por alumno activo · 30 días').nextSibling).toHaveTextContent(
      '—',
    );
  });
});

describe('WorkerPanel', () => {
  const requests = (n: number) => [
    { day: '2026-11-27', requests: n },
    { day: '2026-11-28', requests: 0 },
  ];

  it('the requests against the monthly 10.000.000 and a chart of them', () => {
    const { container } = render(
      <WorkerPanel report={emptyReport({ workerRequests: requests(2_500_000) })} />,
    );
    expect(
      screen.getByText(/2\.500\.000 de 10\.000\.000 incluidos al mes \(25 ?%\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Pedidos al Worker por día' })).toBeInTheDocument();
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe('var(--area-health)');
  });

  it('from 80 % of the month on the columns turn red', () => {
    const { container } = render(
      <WorkerPanel report={emptyReport({ workerRequests: requests(8_000_000) })} />,
    );
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe('var(--danger)');
  });

  it('when they could not be read it says so, without a chart or a total', () => {
    render(<WorkerPanel report={emptyReport()} />);
    expect(
      screen.getByText('No se pudieron leer los pedidos. Intenta de nuevo en un rato.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByText(/incluidos al mes/)).toBeNull();
  });
});
