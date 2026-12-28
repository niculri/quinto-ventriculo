// What the home page's sections show: the preferences as the student just chose them (while they are saved), the
// courses of «Hoy» and of «Tus ramos», and which first steps are done; a course left out counts only for `card`.

import type { Catalog } from '@qv/schema';
import { anyOn } from '@qv/study';
import type { StudyPlan } from '@qv/study';
import { buildAnkiTree, courseDeck } from '../../catalog/model/tree';
import { paths } from '../../../shared/lib/paths';
import { useSavePreferences } from '../../progress/queries';
import type { StudyPreferences } from '../../progress/api/repository';
import { courseContext, withCareer } from '../model/career';
import { showFirstSteps } from '../model/firstSteps';
import { leftOut, myCourses } from '../model/myCourses';
import { keptDecks, todayCourses } from '../model/todayCourses';

export function useHomeSections(catalog: Catalog, saved: StudyPreferences, plan: StudyPlan) {
  const save = useSavePreferences();
  const shown = save.isPending ? save.variables.to : saved;
  const tree = buildAnkiTree(catalog);
  const out = leftOut(shown);
  const today = todayCourses(catalog, plan, out);
  const context = courseContext(catalog, plan, shown);
  const mine = myCourses(catalog, shown, context.active);
  const somethingOn = anyOn(keptDecks(tree, out), plan);
  const withDecks = mine.cards.filter((c) => courseDeck(tree, c.id));
  const choose = withDecks.length >= 1 ? paths.chooseUnits(withDecks[0]!) : '#tus-ramos';
  const steps = {
    course: shown.semester !== null || mine.cards.length + mine.soon.length > 0 || today.length > 0,
    unit: somethingOn,
    card: plan.answeredDecks.length > 0,
  };
  return {
    save: (prefs: StudyPreferences) => save.mutate({ from: shown, to: prefs }),
    shown,
    career: withCareer(shown, context),
    context,
    today,
    mine,
    choose,
    steps,
    showSteps: showFirstSteps(steps, shown),
  };
}
