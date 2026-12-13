// «Opciones» → «Tus ramos»: the lists as saved, what each course is changed to until «Guardar», saving it, and which
// courses the last save moved to another list.

import { useState } from 'react';
import { useCatalog } from '../../catalog/hooks/useCatalog';
import { usePreferences, useSavePreferences, useStudyPlan } from '../../progress/queries';
import { errorText } from '../../../shared/lib/errorText';
import { courseLists, withStatuses } from '../model/courseLists';
import { courseStatus, leftOut } from '../model/myCourses';
import type { CourseStatus } from '../model/myCourses';
import { todayCourses } from '../model/todayCourses';
import { useCourseSettingsStrings as s } from './strings/useCourseSettings.strings';

export function useCourseSettings() {
  const catalog = useCatalog();
  const preferences = usePreferences();
  const plan = useStudyPlan();
  const save = useSavePreferences();
  const [changes, setChanges] = useState<ReadonlyMap<string, CourseStatus>>(() => new Map());
  const [moved, setMoved] = useState<ReadonlySet<string>>(() => new Set());
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parts = [catalog, preferences, plan];
  const failed = parts.find((p) => p.isError);
  const catalogData = catalog.data;
  const prefs = preferences.prefs;
  const planData = plan.data;
  if (!catalogData || !prefs || !planData) {
    return {
      ready: false as const,
      error: failed?.error ?? null,
      retry: () => parts.forEach((p) => p.isError && void p.refetch()),
    };
  }

  const active = new Set(
    todayCourses(catalogData, planData, leftOut(prefs)).map((n) => n.ref.course.id),
  );
  const lists = courseLists(catalogData, prefs, active);
  const next = withStatuses(prefs, changes);

  const change = (id: string, status: CourseStatus) => {
    setSaved(false);
    setMoved(new Set());
    setChanges((m) => {
      const out = new Map(m);
      if (courseStatus(prefs, id) === status) out.delete(id);
      else out.set(id, status);
      return out;
    });
  };

  const submit = async () => {
    setError(null);
    try {
      await save.mutateAsync({ from: prefs, to: next });
      setMoved(new Set(changes.keys()));
      setChanges(new Map());
      setSaved(true);
    } catch (e) {
      setError(errorText(e, s.notSaved));
    }
  };

  return {
    ready: true as const,
    catalog: catalogData,
    lists,
    statusOf: (id: string) => changes.get(id) ?? courseStatus(prefs, id),
    moved,
    change,
    save: () => void submit(),
    dirty: next !== prefs,
    saving: save.isPending,
    saved,
    error,
  };
}
