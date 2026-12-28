// The student's progress on the curriculum: each course passed, studying or new, shown at once when
// changed and saved a moment after the last change, all of them in one save; «Deshacer» goes back one change.
import { useEffect, useEffectEvent, useState } from 'react';
import type { Catalog } from '@qv/schema';
import type { Curriculum } from '@qv/schema/curriculum';
import type { StudyPreferences } from '@qv/schema/user';
import { applyPreferencesPatch, preferencesPatch } from '@qv/study';
import { courseContext, withCareer } from '../../home/model/career';
import { usePreferences, useSavePreferences, useStudyPlan } from '../../progress/queries';
import { curriculumProgress } from '../model/eligibility';
import { curriculumStatus, setCurriculumStatus, setGroupStatus } from '../model/status';
import type { CurriculumStatus } from '../model/status';
import { useCurriculumProgressStrings as s } from './strings/useCurriculumProgress.strings';

/** The changes made within this time of each other go in one save. */
const SAVE_AFTER_MS = 600;

export interface ProgressToast {
  text: string;
  /** The preferences before and after the change «Deshacer» takes back. */
  undo: Edit;
}

/**
 * What the student changed: `next` is `base` with their changes. Kept as changes, not as a copy of the preferences, so
 * a save or «Deshacer» never takes back what another device saved in the meantime.
 */
interface Edit {
  base: StudyPreferences;
  next: StudyPreferences;
}

/** The student's changes on top of `prefs`. */
const replay = (prefs: StudyPreferences, edit: Edit) =>
  applyPreferencesPatch(prefs, preferencesPatch(edit.base, edit.next));

export function useCurriculumProgress(curriculum: Curriculum, catalog: Catalog) {
  const preferences = usePreferences();
  const plan = useStudyPlan();
  const save = useSavePreferences({ answers: false });
  const [pending, setPending] = useState<Edit | null>(null);
  const [toast, setToast] = useState<ProgressToast | null>(null);
  const [failed, setFailed] = useState(false);
  const saved = preferences.prefs;
  const saving = save.isPending;

  const flush = useEffectEvent((edit: Edit | null) => {
    if (!edit) return;
    save.mutate(
      { from: edit.base, to: edit.next },
      {
        // What was changed while it saved (a new edit replaced this one) stays, as changes from what was just saved.
        onSuccess: () =>
          setPending((p) => (p === edit ? null : { base: edit.next, next: p!.next })),
        onError: () => {
          setPending(null);
          setToast(null);
          setFailed(true);
        },
      },
    );
  });
  useEffect(() => {
    if (!pending || saving) return undefined;
    const id = setTimeout(() => flush(pending), SAVE_AFTER_MS);
    return () => clearTimeout(id);
  }, [pending, saving]);
  const flushLeft = useEffectEvent(() => flush(pending));
  // Leaving the page before the moment passes still saves what was changed.
  useEffect(() => () => flushLeft(), []);

  if (!saved || !plan.data) return { ready: false as const };
  const chosen = pending ? replay(saved, pending) : saved;
  const ctx = courseContext(catalog, plan.data, chosen);
  const shown = withCareer(chosen, ctx);
  const nameOf = (id: string) => curriculum.courses.find((c) => c.id === id)!.name;

  const apply = (next: StudyPreferences, text: string) => {
    setFailed(false);
    setToast({ text, undo: { base: next, next: shown } });
    setPending({ base: saved, next });
  };

  return {
    ready: true as const,
    progress: curriculumProgress(curriculum, (id) => curriculumStatus(shown, id)),
    change: (id: string, to: CurriculumStatus) => {
      const c = setCurriculumStatus(shown, id, to, ctx);
      apply(c.prefs, s.one(nameOf(id), to) + (c.leftToday ? s.leftToday : ''));
    },
    changeGroup: (ids: readonly string[], to: CurriculumStatus, label: string) => {
      const c = setGroupStatus(shown, ids, to, ctx);
      apply(c.prefs, s.group(label, to) + (c.leftToday ? s.leftToday : ''));
    },
    toast,
    // Only offered with the notice of a change.
    undo: () => {
      setPending({ base: saved, next: replay(shown, toast!.undo) });
      setToast(null);
    },
    closeToast: () => setToast(null),
    failed,
    closeFailed: () => setFailed(false),
  };
}
