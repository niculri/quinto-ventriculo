// The robots meta is in the head only while asked for, and once.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useNoIndex } from '../useNoIndex';

function Page({ on }: { on: boolean }) {
  useNoIndex(on);
  return null;
}

const metas = () =>
  [...document.head.querySelectorAll('meta[name="robots"]')].map((m) => m.getAttribute('content'));

describe('useNoIndex', () => {
  it('adds noindex while on and takes it away when off or gone', () => {
    const { rerender, unmount } = render(<Page on={false} />);
    expect(metas()).toEqual([]);
    rerender(<Page on />);
    expect(metas()).toEqual(['noindex']);
    rerender(<Page on />);
    expect(metas()).toEqual(['noindex']);
    rerender(<Page on={false} />);
    expect(metas()).toEqual([]);
    rerender(<Page on />);
    unmount();
    expect(metas()).toEqual([]);
  });
});
