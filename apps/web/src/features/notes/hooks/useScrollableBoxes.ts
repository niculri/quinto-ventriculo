// Makes an article's table or formula reachable by keyboard and labeled only while it scrolls sideways; the ones that
// fit stay out of the Tab order.

import { useEffect } from 'react';
import type { RefObject } from 'react';

const BOXES = [
  { selector: '.table-scroll', name: 'Tabla' },
  { selector: '.math-block', name: 'Fórmula' },
];

export function useScrollableBoxes(body: RefObject<HTMLElement | null>, html: string) {
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    const boxes = BOXES.flatMap(({ selector, name }) =>
      [...root.querySelectorAll<HTMLElement>(selector)].map((box, i) => ({
        wrapper: box,
        label: `${name} ${i + 1}`,
      })),
    );
    if (!boxes.length) return;
    const mark = () => {
      for (const { wrapper, label } of boxes) {
        const scrolls = wrapper.scrollWidth > wrapper.clientWidth + 1;
        if (scrolls) {
          wrapper.tabIndex = 0;
          wrapper.setAttribute('role', 'region');
          if (!wrapper.querySelector('caption')) wrapper.setAttribute('aria-label', label);
        } else {
          wrapper.removeAttribute('tabindex');
          wrapper.removeAttribute('role');
          wrapper.removeAttribute('aria-label');
        }
      }
    };
    mark();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark);
    for (const { wrapper } of boxes) observer?.observe(wrapper);
    return () => observer?.disconnect();
  }, [body, html]);
}
