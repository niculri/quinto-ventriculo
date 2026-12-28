// Tests the folded site's menu: its tree opens over the page and closes by a click outside it or by going somewhere.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fullAnkiStudy } from '../../../test/fakes/repositories';
import { renderApp } from '../../../test/render';

const tree = () => screen.queryByRole('navigation', { name: 'Menú del sitio' });

async function openTree() {
  const user = userEvent.setup();
  renderApp('/home');
  await user.click(await screen.findByRole('button', { name: 'Plegar el menú lateral' }));
  await user.click(screen.getByRole('button', { name: 'Ver los ramos y certámenes' }));
  expect(await screen.findByRole('navigation', { name: 'Menú del sitio' })).toBeInTheDocument();
  return user;
}

describe('the folded menu', () => {
  it('has a link to each course being studied, once they are read', async () => {
    const user = userEvent.setup();
    const local = fullAnkiStudy();
    await local.savePreferences({ addedCourses: { add: ['biologia-celular'], remove: [] } });
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    renderApp('/courses', {
      study: { ...local, preferences: () => held.then(() => local.preferences()) },
    });
    await user.click(await screen.findByRole('button', { name: 'Plegar el menú lateral' }));
    expect(screen.queryByRole('link', { name: 'Biología celular' })).toBeNull();
    release();
    expect(await screen.findByRole('link', { name: 'Biología celular' })).toHaveAttribute(
      'href',
      '/semesters/2/courses/biologia-celular',
    );
  });

  it('closes its tree with a click outside it', async () => {
    const user = await openTree();
    await user.click(screen.getByRole('button', { name: 'Cerrar el menú' }));
    await waitFor(() => expect(tree()).toBeNull());
    expect(screen.getByRole('link', { name: 'La carrera' })).toBeInTheDocument();
  });

  it('closes its tree on going to a page from it', async () => {
    const user = await openTree();
    await user.click(within(tree()!).getByRole('link', { name: 'La carrera' }));
    await waitFor(() => expect(tree()).toBeNull());
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'La carrera' })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );
  });
});
