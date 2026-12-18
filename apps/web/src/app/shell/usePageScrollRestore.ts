// The middle column's scroll on a wide screen, as the router does it for the window: a new page starts at its top (or
// at its #section), and «Atrás» or «Adelante» comes back where it was.
import { useEffect, useLayoutEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import { onPageScroll, pageColumn } from '../../shared/lib/pageScroll';

const places = new Map<string, number>();

export function usePageScrollRestore() {
  const { key, hash } = useLocation();
  const pop = useNavigationType() === NavigationType.Pop;
  useLayoutEffect(() => {
    const column = pageColumn();
    if (!column) return;
    const saved = places.get(key);
    if (pop && saved !== undefined) column.scrollTo(0, saved);
    else if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    else column.scrollTo(0, 0);
  }, [key, hash, pop]);
  useEffect(
    () =>
      onPageScroll(() => {
        places.set(key, pageColumn()?.scrollTop ?? 0);
      }),
    [key],
  );
}
