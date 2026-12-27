// Tests the copying while an article is open: only what has formulas, wherever the copy starts.
import { createEvent, fireEvent, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { mathToCopy } from '../../model/mathSelection';
import { useMathCopy } from '../useMathCopy';

vi.mock('../../model/mathSelection', () => ({ mathToCopy: vi.fn() }));

/** What the page puts in the clipboard: nothing when it leaves the copy to the browser. */
function copy(clipboard = true) {
  const copied: Record<string, string> = {};
  const setData = (type: string, text: string) => {
    copied[type] = text;
  };
  const event = createEvent.copy(document.body, clipboard ? { clipboardData: { setData } } : {});
  fireEvent(document.body, event);
  expect(event.defaultPrevented).toBe(Object.keys(copied).length > 0);
  return copied;
}

beforeEach(() => {
  document.body.innerHTML = '<p>Hola</p>';
  document.getSelection()!.removeAllRanges();
  vi.mocked(mathToCopy).mockReset().mockReturnValue(null);
});

it('copies the LaTeX with and without format, until the article is left', () => {
  const { unmount } = renderHook(() => useMathCopy());
  expect(copy()).toEqual({});
  document.getSelection()!.selectAllChildren(document.body);
  expect(copy()).toEqual({});
  vi.mocked(mathToCopy).mockReturnValue({ text: '$x$', html: '<p>$x$</p>' });
  expect(copy()).toEqual({ 'text/plain': '$x$', 'text/html': '<p>$x$</p>' });
  expect(copy(false)).toEqual({});
  unmount();
  expect(copy()).toEqual({});
});
