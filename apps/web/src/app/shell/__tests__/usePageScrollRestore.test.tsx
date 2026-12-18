// Tests the middle column's scroll: a new page starts at its top or its #section, and «Atrás» comes back where it was.
import { act, render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAGE_SCROLLER_ID } from '../../../shared/lib/pageScroll';
import { usePageScrollRestore } from '../usePageScrollRestore';

function Page() {
  usePageScrollRestore();
  return <h1 id="seccion uno">Página</h1>;
}

/** The column that scrolls on a wide screen, in the document before the page is drawn. */
function column(overflowY: string) {
  const el = document.createElement('div');
  el.id = PAGE_SCROLLER_ID;
  el.style.overflowY = overflowY;
  const to = vi.fn();
  el.scrollTo = to;
  document.body.append(el);
  return { el, to };
}

function setup(entries: string[]) {
  const router = createMemoryRouter([{ path: '*', element: <Page /> }], {
    initialEntries: entries,
    initialIndex: entries.length - 1,
  });
  render(<RouterProvider router={router} />);
  return router;
}

afterEach(() => {
  document.getElementById(PAGE_SCROLLER_ID)?.remove();
  vi.restoreAllMocks();
});

describe('the scroll of the middle column', () => {
  it('a page opened starts at its top', () => {
    const { to } = column('auto');
    const router = setup(['/x/1']);
    expect(to).toHaveBeenLastCalledWith(0, 0);
    act(() => {
      void router.navigate('/x/2');
    });
    expect(to).toHaveBeenCalledTimes(2);
    expect(to).toHaveBeenLastCalledWith(0, 0);
  });

  it('a page opened at a #section scrolls to it, and one whose section is missing stays quiet', () => {
    const { to } = column('auto');
    const router = setup(['/x/1']);
    const target = document.getElementById('seccion uno')!;
    const into = vi.spyOn(target, 'scrollIntoView');
    act(() => {
      void router.navigate('/x/2#seccion%20uno');
    });
    expect(into).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledTimes(1);
    act(() => {
      void router.navigate('/x/3#no-existe');
    });
    expect(into).toHaveBeenCalledTimes(1);
  });

  it('«Atrás» comes back to where the page was left; a page never left goes to its top', () => {
    const { el, to } = column('auto');
    const router = setup(['/x/0', '/x/1']);
    el.scrollTop = 300;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    act(() => {
      void router.navigate('/x/2');
    });
    expect(to).toHaveBeenLastCalledWith(0, 0);

    act(() => {
      void router.navigate(-1);
    });
    expect(to).toHaveBeenLastCalledWith(0, 300);

    act(() => {
      void router.navigate(-1);
    });
    expect(to).toHaveBeenLastCalledWith(0, 0);
  });

  it('forgets the old place when the window takes the scroll from the column', () => {
    const { el, to } = column('auto');
    const router = setup(['/x/0', '/x/1']);
    el.scrollTop = 300;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    el.style.overflowY = 'visible';
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    el.style.overflowY = 'auto';
    act(() => {
      void router.navigate('/x/2');
    });
    act(() => {
      void router.navigate(-1);
    });
    expect(to).toHaveBeenCalledTimes(3);
    expect(to).toHaveBeenLastCalledWith(0, 0);
  });

  it('does nothing while the window is what scrolls', () => {
    const { to } = column('visible');
    const router = setup(['/x/1']);
    act(() => {
      void router.navigate('/x/2');
    });
    expect(to).not.toHaveBeenCalled();
  });
});
