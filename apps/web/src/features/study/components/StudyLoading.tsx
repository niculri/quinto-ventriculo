// A study screen while its deck loads: «Volver» to the deck's page and «Preparando el mazo…», also shown while the
// screen's own code is on its way.

import { Loading } from '../../../shared/ui/Loading';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { StudyFallback } from './StudyFallback';
import { useStudyExit } from '../hooks/useStudyExit';
import { studyLoadingStrings } from './strings/StudyLoading.strings';

export function StudyLoading({ node }: { node: CourseDeckNode }) {
  const exit = useStudyExit(node);
  return (
    <StudyFallback back={exit.to} label={exit.label}>
      <Loading text={studyLoadingStrings.preparingDeck} />
    </StudyFallback>
  );
}
