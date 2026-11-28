// Where the study screen of a deck goes back to, from its address (see `studyExit`).
import { useSearchParams } from 'react-router';
import type { CourseDeckNode } from '../../catalog/model/tree';
import { studyExit } from '../model/exit';

export function useStudyExit(node: CourseDeckNode) {
  const [search] = useSearchParams();
  return studyExit(node, search);
}
