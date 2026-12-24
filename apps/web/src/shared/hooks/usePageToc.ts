// The index of a page that the site writes itself: the headings with an id that are on it now, followed as they change
// (a list that arrives, a filter).
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { TocEntry } from '@qv/schema';
import { HEADINGS } from './useActiveSection';

export function usePageToc(container: RefObject<HTMLElement | null>): TocEntry[] {
  const [toc, setToc] = useState<TocEntry[]>([]);
  useEffect(() => {
    const el = container.current!;
    const read = () => {
      const next = [...el.querySelectorAll<HTMLElement>(HEADINGS)].map((h) => ({
        anchor: h.id,
        title: h.textContent,
        level: h.tagName === 'H2' ? (2 as const) : (3 as const),
      }));
      setToc((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(el, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [container]);
  return toc;
}
