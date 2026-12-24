// The index bar of a narrow screen: a touch outside it or Escape closes its panel.
import { useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export function useTocBar(open: boolean, setOpen: Dispatch<SetStateAction<boolean>>) {
  const tocBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!tocBarRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);
  return tocBarRef;
}
