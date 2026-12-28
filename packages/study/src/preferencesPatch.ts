// The preferences saved as a patch: only what changed, and the lists as what they gained and lost, so two devices do
// not overwrite each other; applying one gives what save_study_preferences() stores.
import { PreferencesPatch } from '@qv/schema/user';
import type { ListPatch, StudyPreferences } from '@qv/schema/user';

type ListName =
  | 'addedCourses'
  | 'removedCourses'
  | 'completedCourses'
  | 'takingCourses'
  | 'dismissed';

/** How many of each list the database keeps (its checks): the newest stay. */
const PREFERENCE_LIST_CAPS: Record<ListName, number> = {
  addedCourses: 100,
  removedCourses: 100,
  completedCourses: 100,
  takingCourses: 100,
  dismissed: 50,
};

const LISTS: readonly ListName[] = [
  'addedCourses',
  'removedCourses',
  'completedCourses',
  'takingCourses',
  'dismissed',
];
/** The list a course cannot be in at the same time: what a patch adds to one leaves the other. */
const OTHER_LIST: Partial<Record<ListName, ListName>> = {
  addedCourses: 'removedCourses',
  removedCourses: 'addedCourses',
};
const FIELDS = [
  'timeZone',
  'dayStartsAt',
  'learnAheadMinutes',
  'newCardsIgnoreReviewLimit',
  'applyAllParentLimits',
  'fullAnki',
  'fourButtons',
  'showAnswerTimer',
  'welcomeSeen',
  'semester',
] as const satisfies readonly Exclude<keyof StudyPreferences, ListName>[];

/** What `next` changes of `before`; with nothing stored yet, all of it. */
export function preferencesPatch(
  before: StudyPreferences | null,
  next: StudyPreferences,
): PreferencesPatch {
  const patch: Record<string, unknown> = {};
  for (const field of FIELDS) {
    if (before?.[field] !== next[field]) patch[field] = next[field];
  }
  for (const list of LISTS) {
    const now = next[list];
    // (the courses taken, null until they are chosen: an empty choice is one too)
    if (now === null) continue;
    const was = before?.[list] ?? [];
    const add = now.filter((x) => !was.includes(x));
    const remove = was.filter((x) => !now.includes(x));
    if (add.length || remove.length || before?.[list] === null) patch[list] = { add, remove };
  }
  return PreferencesPatch.parse(patch);
}

/** `list` without what the patch takes out or adds, then what it adds (once each), keeping the last `cap`. */
export function applyListPatch(list: readonly string[], patch: ListPatch, cap: number): string[] {
  const add = [...new Set(patch.add)];
  const kept = list.filter((x) => !patch.remove.includes(x) && !add.includes(x));
  return [...kept, ...add].slice(-cap);
}

export function applyPreferencesPatch(
  prefs: StudyPreferences,
  patch: PreferencesPatch,
): StudyPreferences {
  const next: StudyPreferences = { ...prefs };
  for (const field of FIELDS) {
    if (patch[field] !== undefined) Object.assign(next, { [field]: patch[field] });
  }
  for (const list of LISTS) {
    const change = patch[list];
    const other = OTHER_LIST[list];
    const moved = (other && patch[other]?.add) ?? [];
    if (!change && !moved.length) continue;
    next[list] = applyListPatch(
      prefs[list] ?? [],
      { add: change?.add ?? [], remove: [...(change?.remove ?? []), ...moved] },
      PREFERENCE_LIST_CAPS[list],
    );
  }
  // A course completed is no longer taken, also when the page that sends the patch had not seen it completed.
  next.takingCourses &&= next.takingCourses.filter((id) => !next.completedCourses.includes(id));
  return next;
}
