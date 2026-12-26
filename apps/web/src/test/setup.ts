// Setup of the web's Vitest tests in jsdom: matchers, cleanup, timeouts and the browser APIs jsdom lacks.
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// With the machine busy (several suites at once, or other work), a lazy page can take seconds to appear: what these
// tests look at is what it shows, not how fast. `findBy*` and `waitFor` wait this long, and still answer at once when
// it is there.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
  // user-event keeps on the element whether it took the pointer, and the page's body outlives each test: with a dialog
  // open it did not.
  for (const kept of Object.getOwnPropertySymbols(document.body)) {
    if (kept.description === 'Last check for pointer-events') {
      Reflect.deleteProperty(document.body, kept);
    }
  }
});

// jsdom does not ship these browser APIs.
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (q: string) =>
    ({
      matches: false,
      media: q,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
window.scrollTo = () => {};
Element.prototype.scrollTo = () => {};
Element.prototype.scrollBy = () => {};
Element.prototype.scrollIntoView = () => {};
