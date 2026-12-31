// Integration tests for the upgraded «Reportes» triage inbox: filters, search, sorting, compact view,
// 1-click quick resolution, Shift+Click range selection, and bulk resolution (1-click and with note).
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../../../test/fakes/api';
import { CATALOG } from '../../../test/fixtures/catalog';
import { renderApp } from '../../../test/render';
import { ReportError, localReportsRepository } from '../../reports/api/repository';
import type { ReportGroup, ReportQueue, ReportsRepository } from '../../reports/api/repository';
import { localAdminRepository } from '../api/repository';

const mkGroup = (id: string, over: Partial<ReportGroup> = {}): ReportGroup => ({
  kind: 'card',
  targetId: `${id}:0`,
  code: `T-PR-01-${id}`,
  version: 1,
  title: null,
  path: null,
  reporters: 1,
  firstAt: `2026-11-0${id}T12:00:00.000Z`,
  lastAt: `2026-11-0${id}T12:00:00.000Z`,
  resolution: null,
  reports: [
    {
      id: `r-${id}`,
      category: 'fact',
      comment: `Comentario ${id}`,
      location: {},
      version: 1,
      createdAt: `2026-11-0${id}T12:00:00.000Z`,
      reporter: null,
    },
  ],
  ...over,
});

const THREE: ReportQueue = {
  open: [
    mkGroup('1', { kind: 'card', reporters: 1 }),
    mkGroup('2', {
      kind: 'note',
      targetId: 'AP-BC-C2-11',
      code: 'QV-BC-C2-11',
      title: 'Traducción',
      reporters: 3,
      reports: [
        {
          id: 'r-2',
          category: 'text',
          comment: 'Falta una tilde en el párrafo',
          location: {},
          version: 1,
          createdAt: '2026-11-02T12:00:00.000Z',
          reporter: null,
        },
      ],
    }),
    mkGroup('3', {
      kind: 'quiz_question',
      targetId: 'quiz-x/P-01',
      code: null,
      version: null,
      title: 'Pregunta clave',
      reporters: 2,
      reports: [
        {
          id: 'r-3',
          category: 'answer_key',
          comment: 'Clave invertida',
          location: {},
          version: null,
          createdAt: '2026-11-03T12:00:00.000Z',
          reporter: null,
        },
      ],
    }),
  ],
  resolved: [],
  blocked: [],
};

const show = (over: Partial<ReportsRepository> = {}) =>
  renderApp('/admin/reports', {
    admin: localAdminRepository({ admin: true }),
    reports: {
      ...localReportsRepository({ admin: true }),
      queue: async () => THREE,
      ...over,
    },
    api: fakeApi({ catalog: async () => CATALOG }),
  });

describe('«Reportes» triage filters, compact mode and quick close', () => {
  it('filters by kind, category, search, resets filters, and toggles compact mode', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText('Falta una tilde en el párrafo');

    // Filter by kind chip.
    await user.click(screen.getByRole('button', { name: 'Apuntes (1)' }));
    expect(screen.getByText('Falta una tilde en el párrafo')).toBeInTheDocument();
    expect(screen.queryByText('Comentario 1')).toBeNull();
    expect(screen.getByText('Mostrando 1 de 3')).toBeInTheDocument();

    // Reset with «Limpiar filtros».
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByText('Comentario 1')).toBeInTheDocument();

    // Search + clear button + no-match state.
    const search = screen.getByRole('searchbox', { name: 'Buscar reportes' });
    await user.type(search, 'nada-coincide');
    expect(screen.getByText('Ningún reporte coincide con estos filtros.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(screen.getByText('Clave invertida')).toBeInTheDocument();

    // Category select and sort select.
    await user.click(screen.getByRole('button', { name: /Categoría/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'La clave está mal' }));
    expect(screen.getByText('Clave invertida')).toBeInTheDocument();
    expect(screen.queryByText('Comentario 1')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Todos (3)' }));
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    await user.click(screen.getByRole('button', { name: /Ordenar por/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Más reportados' }));

    // Compact view hides full thread until expanded.
    await user.click(screen.getByRole('switch', { name: 'Vista compacta' }));
    const expandButtons = screen.getAllByRole('button', { name: 'Ver detalles' });
    expect(expandButtons).toHaveLength(3);
    await user.click(expandButtons[0]!);
    expect(screen.getByRole('button', { name: 'Ocultar detalles' })).toBeInTheDocument();
  });

  it('supports 1-click quick close (Corregido and No es error) and shows error if refused', async () => {
    const user = userEvent.setup();
    const resolve = vi
      .fn<ReportsRepository['resolve']>()
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(new ReportError('Ya se cerró'))
      .mockRejectedValueOnce(new Error('network'));
    show({ resolve });
    await screen.findByText('Comentario 1');

    // 1-click «Corregido».
    const fixedButtons = screen.getAllByRole('button', { name: 'Corregido' });
    await user.click(fixedButtons[0]!);
    expect(await screen.findByText('Cerrado: Corregido.')).toBeInTheDocument();

    // 1-click «No es error» with ReportError and generic Error.
    const notErrorButtons = screen.getAllByRole('button', { name: 'No es error' });
    await user.click(notErrorButtons[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya se cerró');

    await user.click(notErrorButtons[1]!);
    expect(await screen.findByText('No se pudo resolver.')).toBeInTheDocument();
  });
});

describe('«Reportes» multi-select and bulk close', () => {
  it('selects via checkboxes, Shift+Click, Select all, Escape, and closes in bulk (1-click and with note)', async () => {
    const user = userEvent.setup();
    const resolve = vi.fn<ReportsRepository['resolve']>().mockResolvedValue(1);
    show({ resolve });
    await screen.findByText('Comentario 1');

    const checkboxes = screen.getAllByRole('checkbox');
    // checkboxes[0] is Select all, checkboxes[1..3] are the 3 groups (sorted newest: 3, 2, 1).
    await user.click(checkboxes[1]!);
    expect(screen.getByText('1 seleccionado')).toBeInTheDocument();

    // Shift+Click on the 3rd group selects the whole range (3 selected).
    fireEvent.click(checkboxes[3]!, { shiftKey: true });
    expect(screen.getByText('3 seleccionados')).toBeInTheDocument();

    // Non-Escape key keeps selection; Escape clears selection.
    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByText('3 seleccionados')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('region', { name: 'Acciones para reportes seleccionados' }),
    ).toBeNull();

    // Select all & deselect all, then select one and toggle it off.
    await user.click(checkboxes[0]!);
    expect(screen.getByText('3 seleccionados')).toBeInTheDocument();
    await user.click(checkboxes[0]!);
    expect(
      screen.queryByRole('region', { name: 'Acciones para reportes seleccionados' }),
    ).toBeNull();

    await user.click(checkboxes[1]!);
    await user.click(checkboxes[1]!);
    expect(
      screen.queryByRole('region', { name: 'Acciones para reportes seleccionados' }),
    ).toBeNull();

    // Bulk 1-click «Corregidos» on 2 selected items.
    await user.click(checkboxes[1]!);
    await user.click(checkboxes[2]!);
    const bar = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar).getByRole('button', { name: 'Corregidos' }));
    expect(await screen.findByText('2 reportes cerrados.')).toBeInTheDocument();
    expect(resolve).toHaveBeenCalledTimes(2);

    // Bulk «No son error» on 1 selected item.
    await user.click(checkboxes[1]!);
    const bar2 = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar2).getByRole('button', { name: 'No son error' }));
    expect(await screen.findByText('1 reporte cerrado.')).toBeInTheDocument();

    // Bulk «Resolver con nota…» dialog.
    await user.click(checkboxes[1]!);
    await user.click(checkboxes[2]!);
    const bar3 = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar3).getByRole('button', { name: 'Resolver con nota…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Resolver 2 grupos seleccionados' });
    await user.type(within(dialog).getByLabelText(/Nota/), 'Revisado en lote');
    await user.click(within(dialog).getByRole('button', { name: 'Resolver los 2' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(resolve).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'fixed', note: 'Revisado en lote' }),
    );
  });

  it('reports partial and complete bulk failures clearly and clears selection via X button', async () => {
    const user = userEvent.setup();
    const resolve = vi
      .fn<ReportsRepository['resolve']>()
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(new Error('fail'))
      .mockRejectedValueOnce(new Error('fail'));
    show({ resolve });
    await screen.findByText('Comentario 1');

    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[1]!);
    await user.click(checkboxes[2]!);
    const bar = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar).getByRole('button', { name: 'Corregidos' }));
    expect(await screen.findByText('1 cerrados; 1 no se pudieron cerrar.')).toBeInTheDocument();

    // Complete failure.
    await user.click(checkboxes[1]!);
    const bar2 = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar2).getByRole('button', { name: 'Corregidos' }));
    expect(
      await screen.findByText('No se pudieron cerrar los reportes seleccionados.'),
    ).toBeInTheDocument();

    // Clear via X button.
    await user.click(checkboxes[1]!);
    const bar3 = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar3).getByRole('button', { name: 'Quitar selección' }));
    expect(
      screen.queryByRole('region', { name: 'Acciones para reportes seleccionados' }),
    ).toBeNull();
  });

  it('guards bulk dialog while saving, cancels cleanly, and submits without a note', async () => {
    const user = userEvent.setup();
    let finish: (n: number) => void = () => undefined;
    const resolve = vi.fn<ReportsRepository['resolve']>(
      () => new Promise<number>((r) => (finish = r)),
    );
    show({ resolve });
    await screen.findByText('Comentario 1');

    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[1]!);
    const bar = screen.getByRole('region', { name: 'Acciones para reportes seleccionados' });
    await user.click(within(bar).getByRole('button', { name: 'Resolver con nota…' }));
    await screen.findByRole('dialog', { name: 'Resolver 1 grupo seleccionado' });

    // Escape while not busy closes the dialog without calling resolve.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Open again and close via Cancel.
    await user.click(within(bar).getByRole('button', { name: 'Resolver con nota…' }));
    const dialogCancel = await screen.findByRole('dialog', {
      name: 'Resolver 1 grupo seleccionado',
    });
    await user.click(within(dialogCancel).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Open again, submit without note, and verify busy state blocks Escape and double submit.
    await user.click(within(bar).getByRole('button', { name: 'Resolver con nota…' }));
    const dialog2 = await screen.findByRole('dialog', { name: 'Resolver 1 grupo seleccionado' });
    const form = dialog2.querySelector('form')!;
    await user.click(within(dialog2).getByRole('button', { name: 'Resolver el reporte' }));
    expect(within(dialog2).getByRole('button', { name: 'Guardando…' })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: 'Cerrando…', hidden: true })).toBeDisabled();
    fireEvent.submit(form);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    finish(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ note: null }));
  });

  it('auto-clears the confirmation toast after its timeout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      show({ resolve: vi.fn<ReportsRepository['resolve']>().mockResolvedValue(1) });
      await screen.findByText('Comentario 1');
      await user.click(screen.getAllByRole('button', { name: 'Corregido' })[0]!);
      expect(await screen.findByText('Cerrado: Corregido.')).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4500);
      });
      expect(screen.queryByText('Cerrado: Corregido.')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
