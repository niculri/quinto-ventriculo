// Where the reader is in a page, for the table of contents: the section being read and how much has been read.

import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { atPageBottom, onPageScroll } from '../lib/pageScroll';

/** Just under the site's bar (5.75rem) and, below lg, the TOC's bar (8.5rem). */
const readingLine = () => (window.innerWidth < 1024 ? 150 : 120);

/** What the index lists: the headings one can go to. */
export const HEADINGS = 'h2[id], h3[id]';

export interface ReadingPosition {
  active: string | null;
  progress: number;
}

export function useActiveSection(
  container: RefObject<HTMLElement | null>,
  ready: boolean,
): ReadingPosition {
  const [position, setPosition] = useState<ReadingPosition>({ active: null, progress: 0 });

  useEffect(() => {
    const el = container.current;
    if (!ready || !el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const headings = [...el.querySelectorAll<HTMLElement>(HEADINGS)];
      const READING_LINE = readingLine();
      let active: string | null = null;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= READING_LINE) active = h.id;
        else break;
      }
      // At the bottom the last headings never reach the line: the last one in sight is the one being read.
      const atBottom = atPageBottom();
      if (atBottom) {
        const visible = headings.filter((h) => h.getBoundingClientRect().top < window.innerHeight);
        active = visible.at(-1)?.id ?? active;
      }
      const box = el.getBoundingClientRect();
      const span = box.height - window.innerHeight + READING_LINE;
      const progress = span > 0 ? Math.min(1, Math.max(0, (READING_LINE - box.top) / span)) : 1;
      setPosition((p) =>
        p.active === active && Math.abs(p.progress - progress) < 0.002 ? p : { active, progress },
      );
    };
    const onMove = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const stopScroll = onPageScroll(onMove);
    window.addEventListener('resize', onMove);
    return () => {
      stopScroll();
      window.removeEventListener('resize', onMove);
      cancelAnimationFrame(frame);
    };
  }, [container, ready]);

  return position;
}
