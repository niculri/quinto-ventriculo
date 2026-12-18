// Tests what scrolls the page: the middle column when it scrolls, the window when it does not.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PAGE_SCROLLER_ID,
  atPageBottom,
  onPageScroll,
  pageColumn,
  pageScrollTop,
  scrollPageBy,
  scrollPageTo,
} from '../pageScroll';

function column(overflowY: string, size = { top: 0, view: 400, height: 1000 }) {
  const el = document.createElement('div');
  el.id = PAGE_SCROLLER_ID;
  el.style.overflowY = overflowY;
  el.scrollTop = size.top;
  Object.defineProperty(el, 'clientHeight', { value: size.view });
  Object.defineProperty(el, 'scrollHeight', { value: size.height });
  const to = vi.fn();
  const by = vi.fn();
  el.scrollTo = to;
  el.scrollBy = by;
  document.body.append(el);
  return { el, to, by };
}

afterEach(() => {
  document.getElementById(PAGE_SCROLLER_ID)?.remove();
  vi.restoreAllMocks();
});

describe('the column that scrolls the page', () => {
  it('is the middle column only while it scrolls itself', () => {
    expect(pageColumn()).toBeNull();
    const { el } = column('visible');
    expect(pageColumn()).toBeNull();
    el.style.overflowY = 'auto';
    expect(pageColumn()).toBe(el);
  });

  it('gives the scroll of the column, or of the window without one', () => {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(55);
    expect(pageScrollTop()).toBe(55);
    column('auto', { top: 120, view: 400, height: 1000 });
    expect(pageScrollTop()).toBe(120);
  });

  it('scrolls the column to a place and by an amount, or the window without one', () => {
    const toWindow = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const byWindow = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    scrollPageTo({ top: 10 });
    scrollPageBy(20);
    expect(toWindow).toHaveBeenCalledWith({ top: 10 });
    expect(byWindow).toHaveBeenCalledWith(0, 20);

    const { to, by } = column('auto');
    scrollPageTo({ top: 30 });
    scrollPageBy(40);
    expect(to).toHaveBeenCalledWith({ top: 30 });
    expect(by).toHaveBeenCalledWith(0, 40);
    expect(toWindow).toHaveBeenCalledTimes(1);
    expect(byWindow).toHaveBeenCalledTimes(1);
  });

  it('knows the column is at its end, a few pixels short included', () => {
    const { el } = column('auto', { top: 596, view: 400, height: 1000 });
    expect(atPageBottom()).toBe(true);
    el.scrollTop = 500;
    expect(atPageBottom()).toBe(false);
  });

  it('knows the window is at its end, a few pixels short included', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(700);
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2000);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1296);
    expect(atPageBottom()).toBe(true);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000);
    expect(atPageBottom()).toBe(false);
  });

  it('tells every scroll of the window and of the column, until it is told to stop', () => {
    const { el } = column('auto');
    const listener = vi.fn();
    const stop = onPageScroll(listener);
    window.dispatchEvent(new Event('scroll'));
    el.dispatchEvent(new Event('scroll'));
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    window.dispatchEvent(new Event('scroll'));
    el.dispatchEvent(new Event('scroll'));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('tells the scrolls of the window alone when there is no column', () => {
    const listener = vi.fn();
    const stop = onPageScroll(listener);
    window.dispatchEvent(new Event('scroll'));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });
});
