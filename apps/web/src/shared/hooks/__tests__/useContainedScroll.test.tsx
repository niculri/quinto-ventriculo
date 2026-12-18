// Tests keeping the wheel inside a panel: what the panel (or something inside it) cannot scroll never scrolls the page.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useContainedScroll } from '../useContainedScroll';

function Panel() {
  const ref = useContainedScroll<HTMLDivElement>();
  return (
    <div ref={ref} data-testid="panel">
      <div data-testid="inner">
        <svg data-testid="icon" />
        text
      </div>
    </div>
  );
}

/** Makes an element scroll: `height` of content in a window of `view`, at `top`, with this `overflow`. */
function scrolls(
  el: HTMLElement,
  o: { height: number; view: number; top: number; overflow?: string },
) {
  Object.defineProperty(el, 'scrollHeight', { value: o.height, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: o.view, configurable: true });
  el.scrollTop = o.top;
  el.style.overflowY = o.overflow ?? 'auto';
}

/** Whether the page was kept from scrolling by a wheel of `deltaY` over `target`. */
function kept(target: EventTarget, deltaY: number) {
  const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

function setup() {
  const view = render(<Panel />);
  return {
    panel: view.getByTestId('panel'),
    inner: view.getByTestId('inner'),
    icon: view.getByTestId('icon'),
  };
}

describe('the wheel over a menu panel', () => {
  it('never scrolls the page when the panel has nothing to scroll', () => {
    const { panel, inner } = setup();
    expect(kept(panel, 40)).toBe(true);
    expect(kept(inner, -40)).toBe(true);
  });

  it('lets a panel with room scroll, in the way it has room and not in the other', () => {
    const { panel, inner } = setup();
    scrolls(panel, { height: 500, view: 200, top: 0 });
    expect(kept(inner, 40)).toBe(false);
    expect(kept(inner, -40)).toBe(true);
    scrolls(panel, { height: 500, view: 200, top: 150 });
    expect(kept(inner, 40)).toBe(false);
    expect(kept(inner, -40)).toBe(false);
    scrolls(panel, { height: 500, view: 200, top: 300 });
    expect(kept(inner, 40)).toBe(true);
    expect(kept(inner, -40)).toBe(false);
  });

  it('a wheel that goes nowhere is left alone', () => {
    const { panel } = setup();
    expect(kept(panel, 0)).toBe(false);
  });

  it('a panel that has content but does not scroll (overflow hidden) keeps the wheel', () => {
    const { panel } = setup();
    scrolls(panel, { height: 500, view: 200, top: 0, overflow: 'hidden' });
    expect(kept(panel, 40)).toBe(true);
  });

  it('something inside that can scroll takes the wheel even if the panel itself cannot', () => {
    const { panel, inner } = setup();
    scrolls(inner, { height: 500, view: 200, top: 0, overflow: 'scroll' });
    expect(kept(inner, 40)).toBe(false);
    scrolls(inner, { height: 500, view: 200, top: 300, overflow: 'scroll' });
    expect(kept(inner, 40)).toBe(true);
    expect(kept(panel, 40)).toBe(true);
  });

  it('works from a drawing inside the panel', () => {
    const { panel, icon } = setup();
    scrolls(panel, { height: 500, view: 200, top: 0 });
    expect(kept(icon, 40)).toBe(false);
    expect(kept(icon, -40)).toBe(true);
  });

  it('keeps the wheel from something that is not an element, which cannot say what scrolls', () => {
    const { panel, inner } = setup();
    scrolls(panel, { height: 500, view: 200, top: 150 });
    expect(kept(inner.lastChild!, 40)).toBe(true);
  });
});
