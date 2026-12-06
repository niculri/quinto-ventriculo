// What «Publicaciones» changes: a mark by hand, publishing and undoing in batches (their progress goes into the
// overview) and a task left half done; then the panel and every read of the material are read again.
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { releaseTitle, reviewChecks } from '@qv/release-review';
import type { ReviewList } from '@qv/release-review';
import type {
  AnnouncementDraft,
  ReleaseMark,
  ReleaseMarkId,
  ReleaseOverview,
  ReleaseTask,
} from '@qv/schema';
import { useApi } from '../../../shared/hooks/useApi';
import { useRefreshContent } from '../../../shared/hooks/useRefreshContent';
import { ApiRequestError } from '../../../shared/lib/api';
import { releaseKeys } from '../api/releases';
import { discardAll, runBatches } from '../model/releaseTask';
import { announcementKeys } from '../api/announcements';
import type { FailedAnnouncement } from '../api/announcements';
import { newsKeys } from '../../news/api/queries';

/** Shows the change at once and undoes it if saving fails; if the draft changed meanwhile, the summary is read again. */
export function useSetReleaseMark(fingerprint: string, by: string) {
  const api = useApi();
  const client = useQueryClient();
  const setMarks = (marks: (old: ReleaseMark[]) => ReleaseMark[]) =>
    client.setQueryData<ReleaseOverview>(
      releaseKeys.overview,
      // The marks are only shown under a draft that was read.
      (o) =>
        o && {
          ...o,
          summary: { ...o.summary, marks: marks(o.summary.marks) },
        },
    );
  return useMutation({
    mutationFn: ({ mark, checked }: { mark: ReleaseMarkId; checked: boolean }) =>
      api.setReleaseMark(fingerprint, mark, checked),
    onMutate: ({ mark, checked }) => {
      const before = client.getQueryData<ReleaseOverview>(releaseKeys.overview);
      setMarks((old) => {
        const rest = old.filter((m) => m.mark !== mark);
        return checked
          ? [...rest, { mark, checkedBy: by, checkedAt: new Date().toISOString() }]
          : rest;
      });
      return { before };
    },
    onSuccess: ({ marks }) => setMarks(() => marks),
    onError: (e, _vars, context) => {
      // Without data, setQueryData changes nothing.
      client.setQueryData(releaseKeys.overview, context?.before);
      if (e instanceof ApiRequestError && e.status === 409) {
        void client.invalidateQueries({ queryKey: releaseKeys.overview });
      }
    },
  });
}

/** Writes the task into the overview, so that its progress shows wherever the panel shows the task. */
function useShowTask() {
  const client = useQueryClient();
  return (task: ReleaseTask) =>
    client.setQueryData<ReleaseOverview>(releaseKeys.overview, (o) => o && { ...o, task });
}

/** After publishing, undoing or discarding, even halfway: the panel, the record, the news and the material. */
function useAfterRelease() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: releaseKeys.overview }),
      client.invalidateQueries({ queryKey: releaseKeys.log }),
      client.invalidateQueries({ queryKey: announcementKeys.list, exact: true }),
      client.invalidateQueries({ queryKey: newsKeys.feed }),
    ]);
}

/**
 * The start, every batch of the atlas and the finish. With an announcement, it is saved in the finish; if that fails, it
 * is kept for «Guardar el anuncio».
 */
export function usePublishRelease() {
  const api = useApi();
  const client = useQueryClient();
  const refreshContent = useRefreshContent();
  const show = useShowTask();
  const settled = useAfterRelease();
  return useMutation({
    mutationKey: releaseKeys.running,
    mutationFn: async ({
      overview,
      review,
      announcement,
    }: {
      overview: ReleaseOverview;
      review: ReviewList;
      announcement: AnnouncementDraft | null;
    }) => {
      const started = await api.publishRelease({
        fingerprint: overview.summary.fingerprint,
        title: releaseTitle(overview.summary),
        checks: reviewChecks(review),
      });
      await runBatches(started.task, api.publishStep, show);
      return api.publishFinish({ id: started.id, announcement });
    },
    onSuccess: (result, { announcement }) => {
      if (result.announcement === 'failed' && announcement) {
        client.setQueryData<FailedAnnouncement>(announcementKeys.failed, {
          releaseId: result.id,
          draft: announcement,
        });
      }
      refreshContent();
    },
    onSettled: settled,
  });
}

/** In one call, or in batches when the publication moved rows of the atlas. */
export function useRevertRelease() {
  const api = useApi();
  const refreshContent = useRefreshContent();
  const show = useShowTask();
  const settled = useAfterRelease();
  return useMutation({
    mutationKey: releaseKeys.running,
    mutationFn: async (id: number) => {
      const r = await api.revertRelease(id);
      if (!('task' in r)) return r;
      await runBatches(r.task, api.revertStep, show);
      return api.revertFinish(id);
    },
    onSuccess: refreshContent,
    onSettled: settled,
  });
}

/** Whether this tab is publishing or undoing from its popup: its task is not one found half done. */
export const useReleaseRunning = () => useIsMutating({ mutationKey: releaseKeys.running }) > 0;

/**
 * A task found half done when the panel opened: going on to the end (a publication goes out without announcement) or
 * putting back what it wrote.
 */
export function useHalfDoneTask() {
  const api = useApi();
  const refreshContent = useRefreshContent();
  const show = useShowTask();
  const settled = useAfterRelease();
  const proceed = useMutation({
    mutationFn: async (task: ReleaseTask) => {
      const publish = task.kind === 'publish';
      await runBatches(task, publish ? api.publishStep : api.revertStep, show);
      const id = task.releaseId;
      return publish ? api.publishFinish({ id, announcement: null }) : api.revertFinish(id);
    },
    onSuccess: refreshContent,
    onSettled: settled,
  });
  const discard = useMutation({
    mutationFn: (task: ReleaseTask) =>
      discardAll(task, task.kind === 'publish' ? api.publishDiscard : api.revertDiscard, show),
    onSuccess: refreshContent,
    onSettled: settled,
  });
  return { proceed, discard };
}
