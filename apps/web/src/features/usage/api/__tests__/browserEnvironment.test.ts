// Tests the browser as the usage recorder sees it: the device from the screen and the pointer, the tab hiding and
// showing (also by pagehide and pageshow, told only once), and the timer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserEnvironment } from '../browserEnvironment';

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(v: DocumentVisibilityState, fire = true) {
  visibility = v;
  if (fire) document.dispatchEvent(new Event('visibilitychange'));
}

vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);

afterEach(() => {
  visibility = 'visible';
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('browserEnvironment', () => {
  it('the device, from the screen’s short side and the pointer', () => {
    vi.stubGlobal('screen', { width: 390, height: 844 });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
    expect(browserEnvironment().device()).toBe('phone');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(browserEnvironment().device()).toBe('computer');
    vi.stubGlobal('matchMedia', undefined);
    expect(browserEnvironment().device()).toBe('computer');
  });

  it('the clock and whether the page is visible', () => {
    const env = browserEnvironment();
    expect(Math.abs(env.now() - Date.now())).toBeLessThan(1000);
    expect(env.visible()).toBe(true);
    setVisibility('hidden', false);
    expect(env.visible()).toBe(false);
  });

  it('tells each hiding and each return once, until it stops', () => {
    const calls: string[] = [];
    const stop = browserEnvironment().watchPage({
      hidden: () => calls.push('hidden'),
      shown: () => calls.push('shown'),
    });
    setVisibility('visible');
    setVisibility('hidden');
    setVisibility('hidden');
    setVisibility('visible');
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));
    setVisibility('hidden', false);
    window.dispatchEvent(new Event('pageshow'));
    setVisibility('visible', false);
    window.dispatchEvent(new Event('pageshow'));
    stop();
    setVisibility('hidden');
    window.dispatchEvent(new Event('pagehide'));
    expect(calls).toEqual(['hidden', 'shown', 'hidden', 'shown']);
  });

  it('a page that starts hidden tells only its return', () => {
    setVisibility('hidden', false);
    const calls: string[] = [];
    browserEnvironment().watchPage({
      hidden: () => calls.push('hidden'),
      shown: () => calls.push('shown'),
    })();
    expect(calls).toEqual([]);
  });

  it('runs every so often until it stops', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const stop = browserEnvironment().every(30_000, run);
    vi.advanceTimersByTime(60_000);
    stop();
    vi.advanceTimersByTime(60_000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
