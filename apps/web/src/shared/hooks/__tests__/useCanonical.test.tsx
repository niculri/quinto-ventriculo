// The canonical link is in the head only while a path is given, and once.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCanonical } from '../useCanonical';

function Page({ path }: { path: string | null }) {
  useCanonical(path);
  return null;
}

const links = () =>
  [...document.head.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href'));

describe('useCanonical', () => {
  it('points at the www address and goes away with the page', () => {
    const { rerender, unmount } = render(<Page path={null} />);
    expect(links()).toEqual([]);
    rerender(<Page path="/about" />);
    expect(links()).toEqual(['https://www.quintoventriculo.cl/about']);
    rerender(<Page path="/" />);
    expect(links()).toEqual(['https://www.quintoventriculo.cl/']);
    unmount();
    expect(links()).toEqual([]);
  });
});
