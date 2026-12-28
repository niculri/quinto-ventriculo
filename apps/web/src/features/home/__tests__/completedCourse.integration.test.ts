// Tests «Opciones» → «Tus ramos»: a course marked completed leaves «Hoy» and «Tus ramos» of the home page and shows under
// «Completados»; back to «Estudiando» it returns; nothing changes until «Guardar», and it is saved.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { chooseIn } from '../../../test/dom';
import { fakeApi } from '../../../test/fakes/api';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { renderApp } from '../../../test/render';

afterEach(() => window.localStorage.clear());

const status = (name: string) =>
  screen.findByRole('button', { name: new RegExp(`^Qué haces con ${name}`) });
const list = (name: string) => screen.queryByRole('region', { name });
const save = () => screen.getByRole('button', { name: 'Guardar' });

describe('«Tus ramos» in «Opciones»', () => {
  it('«Completo» takes a course out of «Hoy» and «Tus ramos», and «Estudiando» brings it back', async () => {
    const study = fullAnkiStudy();
    const first = renderApp('/home', { study });
    const today = await screen.findByRole('region', { name: 'Hoy' });
    await within(today).findByRole('link', { name: /Anatomía I/ });
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Tus ramos' })).getByRole('link', {
        name: 'Administrar',
      }),
    );
    await waitFor(() => expect(first.router.state.location.pathname).toBe('/settings/courses'));
    // The home page also has a «Tus ramos» heading, shown until the lazy page arrives.
    expect(await screen.findByRole('region', { name: 'Estudiando' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Tus ramos' })).toBeInTheDocument();
    expect(list('Completados')).toBeNull();
    expect(list('Fuera')).toBeNull();
    expect(save()).toBeDisabled();

    await chooseIn(await status('Anatomía I'), 'Completo');
    // Not saved yet: the row stays in its list, with what it will be.
    expect(within(list('Estudiando')!).getByText('Anatomía I')).toBeInTheDocument();
    expect(await status('Anatomía I')).toHaveAccessibleName('Qué haces con Anatomía I: Completo');
    expect(screen.getByText('Sin guardar')).toBeInTheDocument();
    expect((await study.preferences())?.completedCourses ?? []).toEqual([]);

    await userEvent.click(save());
    const completed = await screen.findByRole('region', { name: 'Completados' });
    expect(within(completed).getByText('Anatomía I')).toBeInTheDocument();
    expect(within(completed).getByText(/Cambiado/)).toBeInTheDocument();
    expect(screen.getByText('Guardado')).toBeInTheDocument();
    expect(
      within(list('Estudiando')!).getByText(/No estás estudiando ningún ramo/),
    ).toBeInTheDocument();
    expect((await study.preferences())?.completedCourses).toEqual(['anatomia-1']);
    first.unmount();

    const home = renderApp('/home', { study });
    const again = await screen.findByRole('region', { name: 'Hoy' });
    expect(within(again).getByText(/Todavía no activas nada/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Tus ramos' })).queryByRole('link', {
        name: /Anatomía I/,
      }),
    ).toBeNull();
    home.unmount();

    renderApp('/settings/courses', { study });
    await chooseIn(await status('Anatomía I'), 'Estudiando');
    expect(screen.getByText('Sin guardar')).toBeInTheDocument();
    await chooseIn(await status('Anatomía I'), 'Completo');
    expect(save()).toBeDisabled();
    await chooseIn(await status('Anatomía I'), 'Estudiando');
    await userEvent.click(save());
    await waitFor(() => expect(list('Completados')).toBeNull());
    expect(within(list('Estudiando')!).getByText('Anatomía I')).toBeInTheDocument();
    const prefs = await study.preferences();
    // Studied again, to go over it: the curriculum still has it as passed.
    expect(within(list('Estudiando')!).getByText(/Repasando/)).toBeInTheDocument();
    expect(prefs).toMatchObject({
      completedCourses: ['anatomia-1'],
      addedCourses: ['anatomia-1'],
    });
  });

  it('«Fuera» is the home page’s ✕, and a course out goes back to studying from its list', async () => {
    const study = fullAnkiStudy();
    await study.savePreferences({ semester: 2 });
    renderApp('/settings/courses', { study });
    await chooseIn(await status('Biología celular'), 'Fuera');
    await chooseIn(await status('Física'), 'Completo');
    await userEvent.click(save());
    const out = await screen.findByRole('region', { name: 'Fuera' });
    expect(within(out).getByText('Biología celular')).toBeInTheDocument();
    expect(within(out).getByText(/2° Semestre/)).toBeInTheDocument();
    expect(within(list('Completados')!).getByText('Física')).toBeInTheDocument();
    expect(await study.preferences()).toMatchObject({
      removedCourses: ['biologia-celular'],
      completedCourses: ['fisica'],
    });
    await chooseIn(await status('Biología celular'), 'Estudiando');
    expect(within(out).getByText('Biología celular')).toBeInTheDocument();
    await userEvent.click(save());
    await waitFor(() => expect(list('Fuera')).toBeNull());
    expect(within(list('Estudiando')!).getByText('Biología celular')).toBeInTheDocument();
  });

  it('if it cannot read, a retry; if it cannot save, why, and the change waits', async () => {
    const study = fullAnkiStudy();
    study.savePreferences = () => Promise.reject(new Error('sin conexión'));
    const failing = fakeApi({ catalog: () => Promise.reject(new Error('caído')) });
    const broken = renderApp('/settings/courses', { api: failing });
    await userEvent.click(await screen.findByRole('button', { name: /Reintentar/ }));
    expect(await screen.findByRole('button', { name: /Reintentar/ })).toBeInTheDocument();
    broken.unmount();

    renderApp('/settings/courses', { study });
    await chooseIn(await status('Anatomía I'), 'Fuera');
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar: sin conexión');
    expect(screen.getByText('Sin guardar')).toBeInTheDocument();
  });
});
