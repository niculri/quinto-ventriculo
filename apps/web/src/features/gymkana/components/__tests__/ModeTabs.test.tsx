// The gymkana's tabs: the chosen one is selected and reachable with Tab, the arrows go round them, and each one's
// place in the address.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ModeTabs, caTab, modeOf, modeQuery } from '../ModeTabs';

describe('ModeTabs', () => {
  it('marks the chosen tab and moves round the tabs with the arrows', async () => {
    const user = userEvent.setup();
    const onMode = vi.fn();
    render(<ModeTabs active="anki" onMode={onMode} />);
    const anki = screen.getByRole('tab', { name: /Modo Anki/ });
    expect(anki).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Modo CA/ })).toHaveAttribute('tabindex', '-1');
    anki.focus();
    await user.keyboard('{ArrowRight}');
    expect(onMode).toHaveBeenLastCalledWith('ca');
    expect(screen.getByRole('tab', { name: /Modo CA/ })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(onMode).toHaveBeenLastCalledWith('results');
    await user.keyboard('{ArrowRight}');
    expect(onMode).toHaveBeenLastCalledWith('anki');
    await user.keyboard('{ArrowLeft}');
    expect(onMode).toHaveBeenLastCalledWith('results');
    await user.keyboard('a');
    expect(onMode).toHaveBeenCalledTimes(4);
  });

  it('opens the gymkana on a tab from its address, and gives each tab its query', () => {
    expect(caTab('/x/gymkana')).toBe('/x/gymkana?modo=ca');
    expect(modeOf(null)).toBe('anki');
    expect(modeOf('ca')).toBe('ca');
    expect(modeOf('resultados')).toBe('results');
    expect(modeOf('otro')).toBe('anki');
    expect(modeQuery('anki')).toEqual({});
    expect(modeQuery('results')).toEqual({ modo: 'resultados' });
  });
});
