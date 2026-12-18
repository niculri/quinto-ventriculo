// Tests the light tabs: the chosen one, the figure beside a name, selecting by click and by the arrows around the ends.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { UnderlineTabs } from '../UnderlineTabs';
import type { UnderlineTab } from '../UnderlineTabs';

const TABS: UnderlineTab<'a' | 'b' | 'c'>[] = [
  { id: 'a', name: 'Primera', hint: 12 },
  { id: 'b', name: 'Segunda' },
  { id: 'c', name: 'Tercera', hint: 3 },
];

function setup(
  active: 'a' | 'b' | 'c' = 'a',
  tabsRef?: React.RefObject<(HTMLButtonElement | null)[]>,
) {
  const onSelect = vi.fn();
  render(
    <UnderlineTabs
      label="Secciones"
      tabs={TABS}
      active={active}
      onSelect={onSelect}
      {...(tabsRef ? { tabsRef } : {})}
    />,
  );
  return { onSelect, tab: (name: RegExp) => screen.getByRole('tab', { name }) };
}

describe('the light tabs', () => {
  it('mark the chosen one, the only one in the tab order, and show a figure only where there is one', () => {
    const { tab } = setup('b');
    expect(screen.getByRole('tablist', { name: 'Secciones' })).toBeInTheDocument();
    expect(tab(/Segunda/)).toHaveAttribute('aria-selected', 'true');
    expect(tab(/Segunda/)).toHaveAttribute('tabindex', '0');
    expect(tab(/Primera/)).toHaveAttribute('aria-selected', 'false');
    expect(tab(/Primera/)).toHaveAttribute('tabindex', '-1');
    expect(tab(/Primera/)).toHaveTextContent('Primera 12');
    expect(tab(/Segunda/)).toHaveTextContent(/^Segunda$/);
  });

  it('choose by a click', async () => {
    const { onSelect, tab } = setup();
    await userEvent.click(tab(/Tercera/));
    expect(onSelect).toHaveBeenCalledWith('c');
  });

  it('move with the arrows, around the ends, taking the focus along', async () => {
    const { onSelect, tab } = setup('c');
    tab(/Tercera/).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onSelect).toHaveBeenLastCalledWith('a');
    expect(tab(/Primera/)).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(onSelect).toHaveBeenLastCalledWith('c');
    expect(tab(/Tercera/)).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(onSelect).toHaveBeenLastCalledWith('b');
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('ignore other keys', async () => {
    const { onSelect, tab } = setup();
    tab(/Primera/).focus();
    await userEvent.keyboard('{ArrowDown}x');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('give the page its tabs when it keeps the list itself', () => {
    const tabsRef = createRef<(HTMLButtonElement | null)[]>() as React.RefObject<
      (HTMLButtonElement | null)[]
    >;
    tabsRef.current = [];
    const { tab } = setup('a', tabsRef);
    expect(tabsRef.current).toEqual([tab(/Primera/), tab(/Segunda/), tab(/Tercera/)]);
  });
});
