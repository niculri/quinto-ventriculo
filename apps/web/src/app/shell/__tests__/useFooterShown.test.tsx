// Tests how much of the footer is in sight, given to the frame as `--footer-shown`, and kept up to date.
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFooterShown } from '../useFooterShown';

function Frame({ pathname = '/a' }: { pathname?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useFooterShown(ref, pathname);
  return <div ref={ref} data-testid="frame" />;
}

function Detached() {
  const ref = useRef<HTMLDivElement>(null);
  useFooterShown(ref, '/a');
  return null;
}

/** A footer `height` tall whose top is `top` from the window's top. */
function footer(top: number, height: number) {
  const el = document.createElement('footer');
  el.id = 'site-footer';
  el.getBoundingClientRect = () => ({ top, height }) as DOMRect;
  document.body.append(el);
  return el;
}

const shown = (frame: HTMLElement) => frame.style.getPropertyValue('--footer-shown');

afterEach(() => {
  document.getElementById('site-footer')?.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the footer in sight', () => {
  it('is 0 while there is no footer', () => {
    const { getByTestId } = render(<Frame />);
    expect(shown(getByTestId('frame'))).toBe('0px');
  });

  it('is the part of the footer inside the window, never more than its height nor less than 0', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    const el = footer(760, 100);
    const { getByTestId } = render(<Frame />);
    expect(shown(getByTestId('frame'))).toBe('40px');
    el.getBoundingClientRect = () => ({ top: 300, height: 100 }) as DOMRect;
    const again = render(<Frame pathname="/b" />);
    expect(shown(again.getAllByTestId('frame')[1]!)).toBe('100px');
    el.getBoundingClientRect = () => ({ top: 900, height: 100 }) as DOMRect;
    const below = render(<Frame pathname="/c" />);
    expect(shown(below.getAllByTestId('frame')[2]!)).toBe('0px');
  });

  it('measures again on scrolling and on resizing, in the next frame', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    let frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
    });
    const el = footer(900, 100);
    const { getByTestId } = render(<Frame />);
    const frame = getByTestId('frame');
    expect(shown(frame)).toBe('0px');

    el.getBoundingClientRect = () => ({ top: 750, height: 100 }) as DOMRect;
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    expect(shown(frame)).toBe('0px');
    act(() => frames.forEach((cb) => cb(0)));
    expect(shown(frame)).toBe('50px');

    el.getBoundingClientRect = () => ({ top: 700, height: 100 }) as DOMRect;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    act(() => frames.forEach((cb) => cb(0)));
    expect(shown(frame)).toBe('100px');
  });

  it('measures again when the page changes size, where the browser can tell', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(800);
    let changed: () => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          changed = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const el = footer(900, 100);
    const { getByTestId, unmount } = render(<Frame />);
    expect(shown(getByTestId('frame'))).toBe('0px');
    el.getBoundingClientRect = () => ({ top: 780, height: 100 }) as DOMRect;
    act(() => changed());
    expect(shown(getByTestId('frame'))).toBe('20px');
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('does nothing without a frame', () => {
    footer(0, 10);
    expect(() => render(<Detached />)).not.toThrow();
  });
});
