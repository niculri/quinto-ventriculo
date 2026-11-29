// Tests «Bloqueadas» in «Acceso»: blocking an email with a reason, what the popup says it did, the list, the invited
// row of a blocked person, unblocking, and the refusals in the page's words.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../../test/render';
import { AccessError, localAdminRepository } from '../api/repository';

const admin = (o: Parameters<typeof localAdminRepository>[0] = {}) =>
  localAdminRepository({ admin: true, email: 'demo@ug.uchile.cl', ...o });

const section = async () =>
  (await screen.findByRole('heading', { level: 3, name: 'Bloqueadas' })).parentElement!;

describe('«Bloqueadas»', () => {
  it('blocks an email with its reason, says what was done, lists it and unblocks it', async () => {
    renderApp('/admin/access', { admin: admin() });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const blocked = await section();
    expect(blocked).toHaveTextContent('No hay cuentas bloqueadas.');
    const button = within(blocked).getByRole('button', { name: 'Bloquear' });
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest('form')!);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.type(
      within(blocked).getByLabelText('Correo @ug.uchile.cl'),
      ' Luis.Soto@ug.uchile.cl ',
    );
    await user.type(within(blocked).getByLabelText(/Motivo/), '  Comparte la cuenta ');
    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Bloquear a luis.soto@ug.uchile.cl' });
    expect(dialog).toHaveTextContent('Motivo: Comparte la cuenta');
    await user.click(within(dialog).getByRole('button', { name: 'Bloquear' }));
    expect(
      await within(dialog).findByText('1 cuenta bloqueada y 0 sesiones cerradas.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Listo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(blocked).getByLabelText('Correo @ug.uchile.cl')).toHaveValue('');
    const row = (await within(blocked).findByText('luis.soto@ug.uchile.cl')).closest('li')!;
    expect(row).toHaveTextContent(
      /Bloqueada el .+ por demo@ug\.uchile\.cl · sin cuenta · Comparte la cuenta/,
    );
    // Invited too: their row says so, and they cannot be named administrator while blocked.
    const invited = screen
      .getByRole('button', { name: 'Sacar a luis.soto@ug.uchile.cl' })
      .closest('li')!;
    expect(invited).toHaveTextContent('Bloqueada');
    expect(within(invited).queryByRole('button', { name: /Hacer administrador/ })).toBeNull();

    await user.click(
      within(row).getByRole('button', { name: 'Desbloquear a luis.soto@ug.uchile.cl' }),
    );
    const again = await screen.findByRole('dialog', {
      name: 'Desbloquear a luis.soto@ug.uchile.cl',
    });
    await user.click(within(again).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(
      within(row).getByRole('button', { name: 'Desbloquear a luis.soto@ug.uchile.cl' }),
    );
    const confirm = await screen.findByRole('dialog', {
      name: 'Desbloquear a luis.soto@ug.uchile.cl',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await within(blocked).findByText('No hay cuentas bloqueadas.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Hacer administrador a luis.soto@ug.uchile.cl' }),
    ).toBeInTheDocument();
  });

  it('an administrator is not blocked, what was already blocked and a refused email are said apart', async () => {
    const repo = admin({
      blocked: [
        {
          email: 'ana.perez@ug.uchile.cl',
          reason: null,
          blockedBy: 'demo@ug.uchile.cl',
          blockedAt: '2026-11-20T12:00:00.000Z',
          hasAccount: true,
        },
      ],
    });
    const block = vi.fn(() =>
      Promise.resolve({
        blocked: [],
        already: ['ana.perez@ug.uchile.cl'],
        rejected: [
          { email: '', reason: 'empty' as const },
          { email: 'x@gmail.com', reason: 'domain' as const },
        ],
        keptAdmins: ['demo@ug.uchile.cl'],
        sessionsClosed: 2,
      }),
    );
    renderApp('/admin/access', { admin: { ...repo, block } });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const blocked = await section();
    expect(within(blocked).getByText('ana.perez@ug.uchile.cl').closest('li')).toHaveTextContent(
      'tiene cuenta',
    );
    await user.type(within(blocked).getByLabelText('Correo @ug.uchile.cl'), 'demo@ug.uchile.cl');
    await user.click(within(blocked).getByRole('button', { name: 'Bloquear' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bloquear a demo@ug.uchile.cl' });
    expect(dialog).not.toHaveTextContent('Motivo:');
    await user.click(within(dialog).getByRole('button', { name: 'Bloquear' }));
    expect(block).toHaveBeenCalledWith({ emails: ['demo@ug.uchile.cl'], reason: null });
    expect(
      await within(dialog).findByText('0 cuentas bloqueadas y 2 sesiones cerradas.'),
    ).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Ya estaba bloqueada (1)');
    expect(dialog).toHaveTextContent('No se bloqueó (1) · es administrador');
    expect(dialog).toHaveTextContent('Rechazado · (vacío) · vacío');
    expect(dialog).toHaveTextContent('Rechazado · x@gmail.com · no es @ug.uchile.cl');
  });

  it('a refusal stays in the popup, in the page’s words, and both popups can be tried again', async () => {
    const repo = admin({
      blocked: [
        {
          email: 'ana.perez@ug.uchile.cl',
          reason: 'Prueba',
          blockedBy: 'demo@ug.uchile.cl',
          blockedAt: '2026-11-20T12:00:00.000Z',
          hasAccount: false,
        },
      ],
    });
    const block = vi.fn(() =>
      Promise.reject(new AccessError('El motivo tiene a lo más 200 letras.')),
    );
    const unblock = vi.fn(() => Promise.reject(new Error('offline')));
    renderApp('/admin/access', { admin: { ...repo, block, unblock } });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const blocked = await section();
    await user.type(
      within(blocked).getByLabelText('Correo @ug.uchile.cl'),
      'luis.soto@ug.uchile.cl',
    );
    await user.click(within(blocked).getByRole('button', { name: 'Bloquear' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bloquear a luis.soto@ug.uchile.cl' });
    await user.click(within(dialog).getByRole('button', { name: 'Bloquear' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'El motivo tiene a lo más 200 letras.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(blocked).getByLabelText('Correo @ug.uchile.cl')).toHaveValue(
      'luis.soto@ug.uchile.cl',
    );

    await user.click(
      within(blocked).getByRole('button', { name: 'Desbloquear a ana.perez@ug.uchile.cl' }),
    );
    const again = await screen.findByRole('dialog', {
      name: 'Desbloquear a ana.perez@ug.uchile.cl',
    });
    await user.click(within(again).getByRole('button', { name: 'Desbloquear' }));
    expect(await within(again).findByRole('alert')).toHaveTextContent(
      'No se pudo. Revisa tu conexión e intenta de nuevo.',
    );
  });

  it('while it blocks, the popup does not close and its buttons wait', async () => {
    const repo = admin();
    let finish: (r: Awaited<ReturnType<typeof repo.block>>) => void = () => undefined;
    const block = vi.fn(
      () => new Promise<Awaited<ReturnType<typeof repo.block>>>((r) => (finish = r)),
    );
    renderApp('/admin/access', { admin: { ...repo, block } });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const blocked = await section();
    await user.type(
      within(blocked).getByLabelText('Correo @ug.uchile.cl'),
      'luis.soto@ug.uchile.cl',
    );
    await user.click(within(blocked).getByRole('button', { name: 'Bloquear' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bloquear a luis.soto@ug.uchile.cl' });
    await user.click(within(dialog).getByRole('button', { name: 'Bloquear' }));
    expect(within(dialog).getByRole('button', { name: 'Bloqueando…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBe(dialog);
    await act(async () =>
      finish({
        blocked: ['luis.soto@ug.uchile.cl'],
        already: [],
        rejected: [],
        keptAdmins: [],
        sessionsClosed: 1,
      }),
    );
    expect(
      await within(dialog).findByText('1 cuenta bloqueada y 1 sesión cerrada.'),
    ).toBeInTheDocument();
  });
});
