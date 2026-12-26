// Tests publishing and undoing the atlas in batches from «Publicaciones»: the progress bar, a task found half done
// (continued or discarded from its own popup) and a refusal when the tables changed meanwhile.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReleaseOverview, ReleaseTask } from '@qv/schema';
import { NO_CURRICULUM_CHANGE, NO_PLATE_CHANGES } from '@qv/schema/release';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../../../shared/lib/api';
import { renderApp } from '../../../test/render';
import { RELEASE_SUMMARY, atlasTask, releaseApi } from '../../../test/releases';
import { localAdminRepository } from '../api/repository';

afterEach(() => window.sessionStorage.clear());

const READY: ReleaseOverview = {
  supportedSchemaVersion: 1,
  summary: {
    ...RELEASE_SUMMARY,
    findings: RELEASE_SUMMARY.findings.filter((f) => f.rule !== 'class_without_year'),
    marks: [
      { mark: 'answers', checkedBy: 'ana@ug.uchile.cl', checkedAt: '2026-11-07T12:00:00Z' },
      { mark: 'phone', checkedBy: 'ana@ug.uchile.cl', checkedAt: '2026-11-07T12:00:00Z' },
    ],
  },
  browseIndexes: [],
  plates: { ...NO_PLATE_CHANGES, added: 3 },
  curriculum: NO_CURRICULUM_CHANGE,
  task: null,
  suggestedAnnouncement: null,
};

const open = (api: ReturnType<typeof releaseApi>) =>
  renderApp('/admin/releases', { admin: localAdminRepository({ admin: true }), api });

/** A batch that waits until the test lets it go, to look at the bar meanwhile. */
function gate() {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { held, release: () => release() };
}

const finished = (id: number) => ({
  id,
  title: 'Anatomía I · Certamen 1',
  publishedAt: '2026-12-01T15:00:00Z',
  changes: {},
  announcement: 'none' as const,
});

describe('publishing the atlas in batches', () => {
  it('shows the progress of each batch in the popup, and closes after the finish', async () => {
    const second = gate();
    let overview = READY;
    const publishStep = vi.fn(async (id: number) => {
      if (publishStep.mock.calls.length === 2) await second.held;
      const done = publishStep.mock.calls.length * 40_000;
      return atlasTask({ releaseId: id, terms: 71_364, doneTerms: Math.min(done, 71_364) });
    });
    const publishFinish = vi.fn(async ({ id }: { id: number }) => {
      overview = {
        ...READY,
        summary: { ...READY.summary, assessments: [], findings: [] },
        plates: NO_PLATE_CHANGES,
        curriculum: NO_CURRICULUM_CHANGE,
      };
      return finished(id);
    });
    open(
      releaseApi({
        releaseOverview: async () => overview,
        publishRelease: async (body) => ({
          id: 7,
          title: body.title,
          task: atlasTask({ releaseId: 7, terms: 71_364 }),
        }),
        publishStep,
        publishFinish,
      }),
    );
    const button = await screen.findByRole('button', { name: 'Publicar' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    const dialog = await screen.findByRole('alertdialog', { name: '¿Publicar el borrador?' });
    expect(dialog).toHaveTextContent('El atlas se publica por partes');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    const bar = await within(dialog).findByRole('progressbar', { name: 'Avance del atlas' });
    await waitFor(() => expect(bar).toHaveAttribute('aria-valuenow', '56'));
    expect(within(dialog).getByText('Atlas: 40.000 de 71.364 términos')).toBeInTheDocument();
    expect(publishFinish).not.toHaveBeenCalled();
    expect(screen.queryByTestId('release-half-done')).toBeNull();
    second.release();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(publishStep).toHaveBeenCalledTimes(2);
    expect(publishStep).toHaveBeenCalledWith(7);
    expect(publishFinish).toHaveBeenCalledWith({
      id: 7,
      announcement: expect.anything() as unknown,
    });
    expect(await screen.findByText(/El borrador es igual a lo publicado/)).toBeInTheDocument();
  });

  it('a refusal in a batch stays in the popup, and the task is left to continue or discard', async () => {
    let overview = READY;
    open(
      releaseApi({
        releaseOverview: async () => overview,
        publishRelease: async (body) => {
          overview = { ...READY, task: atlasTask({ releaseId: 7, terms: 100, doneTerms: 50 }) };
          return { id: 7, title: body.title, task: atlasTask({ releaseId: 7, terms: 100 }) };
        },
        publishStep: async () => {
          throw new ApiRequestError(
            409,
            'release_task_changed',
            'Las tablas cambiaron mientras tanto: solo queda descartar.',
          );
        },
      }),
    );
    const button = await screen.findByRole('button', { name: 'Publicar' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('solo queda descartar');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByTestId('release-half-done')).toHaveTextContent(
      'Quedó una publicación a medias',
    );
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeDisabled();
  });
});

describe('a draft that only brings the atlas', () => {
  it('can be published, and its popup says the atlas goes in parts', async () => {
    const atlasOnly: ReleaseOverview = {
      ...READY,
      summary: {
        ...READY.summary,
        assessments: [],
        catalog: [],
        noteTypes: [],
        presets: [],
        decks: [],
        findings: [],
      },
    };
    open(releaseApi({ releaseOverview: async () => atlasOnly }));
    const button = await screen.findByRole('button', { name: 'Publicar' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    const dialog = await screen.findByRole('alertdialog', { name: '¿Publicar el borrador?' });
    expect(dialog).toHaveTextContent('El atlas se publica por partes');
    expect(dialog).not.toHaveTextContent('La lista de revisión tiene');
  });
});

describe('a task found half done', () => {
  const halfDone = (task: ReleaseTask) => ({ ...READY, task });

  it('is continued from its popup to the end, without announcement', async () => {
    let overview: ReleaseOverview = halfDone(
      atlasTask({ releaseId: 5, terms: 100, doneTerms: 40 }),
    );
    const publishStep = vi.fn(async (id: number) =>
      atlasTask({ releaseId: id, terms: 100, doneTerms: 100 }),
    );
    const publishFinish = vi.fn(async ({ id }: { id: number }) => {
      overview = { ...READY, task: null };
      return finished(id);
    });
    open(releaseApi({ releaseOverview: async () => overview, publishStep, publishFinish }));
    const box = await screen.findByTestId('release-half-done');
    expect(box).toHaveTextContent('N.º 5 · Anatomía I · Certamen 1.');
    expect(box).toHaveTextContent('Atlas: 40 de 100 términos');
    expect(box).toHaveTextContent('ana@ug.uchile.cl');
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeDisabled();
    expect(
      screen.getByText('Antes, continúa o descarta lo que quedó a medias.'),
    ).toBeInTheDocument();
    await userEvent.click(within(box).getByRole('button', { name: 'Continuar' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: '¿Continuar una publicación?',
    });
    expect(dialog).toHaveTextContent('Sale sin anuncio');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(screen.queryByTestId('release-half-done')).toBeNull());
    expect(publishStep).toHaveBeenCalledWith(5);
    expect(publishFinish).toHaveBeenCalledWith({ id: 5, announcement: null });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('is discarded a batch at a time until nothing of it is left', async () => {
    let overview: ReleaseOverview = halfDone(
      atlasTask({ releaseId: 5, terms: 100, doneTerms: 60 }),
    );
    const publishDiscard = vi.fn(async (id: number) => {
      const left = Math.max(0, 60 - publishDiscard.mock.calls.length * 30);
      if (left === 0) overview = { ...READY, task: null };
      return atlasTask({ releaseId: id, terms: 100, doneTerms: left, undoing: true });
    });
    const publishStep = vi.fn();
    open(releaseApi({ releaseOverview: async () => overview, publishDiscard, publishStep }));
    const box = await screen.findByTestId('release-half-done');
    await userEvent.click(within(box).getByRole('button', { name: 'Descartar' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: '¿Descartar una publicación?',
    });
    expect(dialog).toHaveTextContent('lo publicado queda como antes de empezar');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(screen.queryByTestId('release-half-done')).toBeNull());
    expect(publishDiscard).toHaveBeenCalledTimes(2);
    expect(publishStep).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publicar' })).toBeEnabled());
  });

  it('while it goes on its popup shows the progress, and a refusal stays in it', async () => {
    const held = gate();
    open(
      releaseApi({
        releaseOverview: async () =>
          halfDone(atlasTask({ releaseId: 5, terms: 100, doneTerms: 40 })),
        publishStep: async () => {
          await held.held;
          throw new ApiRequestError(
            409,
            'release_task_changed',
            'Las tablas cambiaron mientras tanto: solo queda descartar.',
          );
        },
      }),
    );
    const box = await screen.findByTestId('release-half-done');
    await userEvent.click(within(box).getByRole('button', { name: 'Continuar' }));
    const dialog = await screen.findByRole('alertdialog', { name: '¿Continuar una publicación?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    expect(await within(dialog).findByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(within(dialog).getByRole('button', { name: 'Continuando…' })).toBeDisabled();
    held.release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('solo queda descartar');
  });

  it('an undo half done is discarded with the batches of undoing', async () => {
    let overview: ReleaseOverview = halfDone(
      atlasTask({ releaseId: 3, kind: 'revert', terms: 50, doneTerms: 10 }),
    );
    const revertDiscard = vi.fn(async (id: number) => {
      overview = { ...READY, task: null };
      return atlasTask({ releaseId: id, kind: 'revert', terms: 50, undoing: true });
    });
    open(releaseApi({ releaseOverview: async () => overview, revertDiscard }));
    const box = await screen.findByTestId('release-half-done');
    await userEvent.click(within(box).getByRole('button', { name: 'Descartar' }));
    const dialog = await screen.findByRole('alertdialog', { name: '¿Descartar un deshacer?' });
    expect(dialog).toHaveTextContent('la publicación queda como estaba');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(screen.queryByTestId('release-half-done')).toBeNull());
    expect(revertDiscard).toHaveBeenCalledWith(3);
  });

  it('a discard half done can only be taken to the end', async () => {
    open(
      releaseApi({
        releaseOverview: async () =>
          halfDone(atlasTask({ releaseId: 5, terms: 100, doneTerms: 30, undoing: true })),
      }),
    );
    const box = await screen.findByTestId('release-half-done');
    expect(box).toHaveTextContent('Quedó a medias el descarte de una publicación');
    expect(within(box).queryByRole('button', { name: 'Continuar' })).toBeNull();
    expect(within(box).getByRole('button', { name: 'Descartar' })).toBeEnabled();
  });

  it('an undo half done is continued with the batches of undoing', async () => {
    let overview: ReleaseOverview = halfDone(
      atlasTask({ releaseId: 3, kind: 'revert', terms: 50, doneTerms: 10 }),
    );
    const revertStep = vi.fn(async (id: number) =>
      atlasTask({ releaseId: id, kind: 'revert', terms: 50, doneTerms: 50 }),
    );
    const revertFinish = vi.fn(async (id: number) => {
      overview = { ...READY, task: null };
      return { id, revertedAt: '2026-12-01T15:10:00Z', changes: {} };
    });
    open(releaseApi({ releaseOverview: async () => overview, revertStep, revertFinish }));
    const box = await screen.findByTestId('release-half-done');
    expect(box).toHaveTextContent('Quedó un deshacer a medias');
    expect(screen.getByRole('button', { name: 'Deshacer la última publicación' })).toBeDisabled();
    await userEvent.click(within(box).getByRole('button', { name: 'Continuar' }));
    const dialog = await screen.findByRole('alertdialog', { name: '¿Continuar un deshacer?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(screen.queryByTestId('release-half-done')).toBeNull());
    expect(revertStep).toHaveBeenCalledWith(3);
    expect(revertFinish).toHaveBeenCalledWith(3);
  });
});

describe('undoing a publication of the atlas', () => {
  it('goes in batches when the publication moved rows of the atlas', async () => {
    let log = [
      {
        id: 6,
        status: 'published' as const,
        title: 'Atlas',
        schemaVersion: 1,
        publishedAt: '2026-12-01T15:00:00.000+00:00',
        publishedBy: 'ana@ug.uchile.cl',
        revertedAt: null,
        revertedBy: null,
        changes: {},
        canRevert: true,
      },
    ];
    const revertRelease = vi.fn(async (id: number) => ({
      id,
      task: atlasTask({ releaseId: id, kind: 'revert', terms: 20 }),
    }));
    const held = gate();
    const revertStep = vi.fn(async (id: number) => {
      await held.held;
      return atlasTask({ releaseId: id, kind: 'revert', terms: 20, doneTerms: 20 });
    });
    const revertFinish = vi.fn(async (id: number) => {
      log = [{ ...log[0]!, canRevert: false }];
      return { id, revertedAt: '2026-12-01T15:10:00Z', changes: {} };
    });
    open(
      releaseApi({
        releaseLog: async () => ({ releases: log }),
        revertRelease,
        revertStep,
        revertFinish,
      }),
    );
    const undo = await screen.findByRole('button', { name: 'Deshacer la última publicación' });
    await waitFor(() => expect(undo).toBeEnabled());
    await userEvent.click(undo);
    const dialog = await screen.findByRole('alertdialog', {
      name: '¿Deshacer la publicación n.º 6?',
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deshacer' }));
    expect(await within(dialog).findByText('Atlas: 0 de 20 términos')).toBeInTheDocument();
    expect(screen.queryByTestId('release-half-done')).toBeNull();
    held.release();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(revertStep).toHaveBeenCalledWith(6);
    expect(revertFinish).toHaveBeenCalledWith(6);
  });
});
