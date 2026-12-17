// Which lectures of the cards page are folded to their title: one at a time, or all at once.
import { useState } from 'react';
import type { Lecture } from '../model/groups';

export function useFoldedLectures(lectures: readonly Lecture[]) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const allFolded = lectures.length > 0 && lectures.every((l) => folded.has(l.id));
  const fold = (id: string) => {
    const next = new Set(folded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setFolded(next);
  };
  const foldAll = () => {
    setFolded(allFolded ? new Set() : new Set(lectures.map((l) => l.id)));
  };
  return { folded, allFolded, fold, foldAll };
}
