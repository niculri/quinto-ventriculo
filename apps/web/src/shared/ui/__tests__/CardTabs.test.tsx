// Tests the big tabs: the chosen one selected and reachable with Tab, the arrows around them, and their layout.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CardTabs } from '../CardTabs';

const TABS = [
  { id: 'a', name: 'Primera', hint: '3 cosas' },
  { id: 'b', name: 'Segunda', hint: '2 cosas' },
  { id: 'c', name: 'Tercera' },
] as const;

describe('CardTabs', () => {
  it('names each tab with its line, and moves around them with the arrows', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<CardTabs label="Partes" tabs={TABS} active="a" onSelect={onSelect} />);
    const first = screen.getByRole('tab', { name: 'Primera 3 cosas' });
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Tercera' })).toHaveAttribute('tabindex', '-1');
    first.focus();
    await user.keyboard('{ArrowLeft}');
    expect(onSelect).toHaveBeenLastCalledWith('c');
    expect(screen.getByRole('tab', { name: 'Tercera' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(onSelect).toHaveBeenLastCalledWith('a');
    await user.click(screen.getByRole('tab', { name: /Segunda/ }));
    expect(onSelect).toHaveBeenLastCalledWith('b');
  });

  it('from three tabs, one under the other on a phone; two go side by side', () => {
    const { rerender } = render(
      <CardTabs label="Partes" tabs={TABS} active="a" onSelect={() => undefined} />,
    );
    expect(screen.getByRole('tablist')).toHaveClass('grid-cols-1', 'sm:grid-cols-3');
    rerender(
      <CardTabs label="Partes" tabs={TABS.slice(0, 2)} active="a" onSelect={() => undefined} />,
    );
    expect(screen.getByRole('tablist')).toHaveClass('grid-cols-2');
  });

  it('up to five tabs, one column each from `sm`; more go three to a row', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `t${i}`, name: `Pestaña ${i + 1}` }));
    const { rerender } = render(
      <CardTabs label="Partes" tabs={many(5)} active="t0" onSelect={() => undefined} />,
    );
    expect(screen.getByRole('tablist')).toHaveClass('grid-cols-1', 'sm:grid-cols-5');
    rerender(<CardTabs label="Partes" tabs={many(7)} active="t0" onSelect={() => undefined} />);
    expect(screen.getByRole('tablist')).toHaveClass('grid-cols-1', 'sm:grid-cols-3');
    expect(screen.getAllByRole('tab')).toHaveLength(7);
  });

  it('gives each tab the ids of the page, when it has them', () => {
    render(
      <CardTabs
        label="Partes"
        tabs={[{ id: 'a', name: 'Una', tabId: 'tab-a', panelId: 'panel-a' }]}
        active="a"
        onSelect={() => undefined}
      />,
    );
    expect(screen.getByRole('tab')).toHaveAttribute('id', 'tab-a');
    expect(screen.getByRole('tab')).toHaveAttribute('aria-controls', 'panel-a');
  });
});
