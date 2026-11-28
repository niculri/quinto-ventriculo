// Where a study screen goes back to: the deck's page, or the gymkana's page when that page opened it.
import { paths } from '../../../shared/lib/paths';
import { gymkanaOrigin } from '../../catalog/model/gymkana';
import { studyBackLabel } from '../../catalog/model/tree';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { exitStrings as s } from './strings/exit.strings';

export interface StudyExit {
  to: string;
  /** What «Volver» names. */
  label: string;
  /** The end screen's button. */
  button: string;
}

export function studyExit(node: CourseDeckNode, search: URLSearchParams): StudyExit {
  const gymkana = gymkanaOrigin(node, search);
  return gymkana
    ? { to: gymkana.to, label: s.gymkana, button: s.backToGymkana }
    : { to: paths.deck(node.ref), label: studyBackLabel(node), button: s.backToDeck };
}
