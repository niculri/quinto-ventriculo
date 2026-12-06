// «Mostrar destacados» and «Mostrar nombres agregados» of «Atlas anatomía», remembered in this browser (both on at first).
import { useState } from 'react';
import { storageKeys } from '../../../shared/lib/storage';

export interface PlateView {
  highlight: boolean;
  names: boolean;
}

const KEY = storageKeys.plateView;
const FIRST: PlateView = { highlight: true, names: true };

function read(): PlateView {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof kept !== 'object' || kept === null) return FIRST;
    const highlight: unknown = Reflect.get(kept, 'highlight');
    const names: unknown = Reflect.get(kept, 'names');
    return {
      highlight: typeof highlight === 'boolean' ? highlight : FIRST.highlight,
      names: typeof names === 'boolean' ? names : FIRST.names,
    };
  } catch {
    return FIRST;
  }
}

export function usePlateView() {
  const [view, setView] = useState(read);
  const update = (change: Partial<PlateView>) => {
    const next = { ...view, ...change };
    setView(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // blocked storage: for this visit
    }
  };
  return {
    view,
    setHighlight: (on: boolean) => update({ highlight: on }),
    setNames: (on: boolean) => update({ names: on }),
    /** The keys D and N. */
    toggle: (which: keyof PlateView) => update({ [which]: !view[which] }),
  };
}

export type PlateViewState = ReturnType<typeof usePlateView>;
