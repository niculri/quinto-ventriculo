// Tests the choice of priorities of an assessment: hidden without them, a switch for each one it has, never none on,
// and a word when one studied without choosing no longer comes.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Priority } from '@qv/schema/user';
import { describe, expect, it, vi } from 'vitest';
import type { DeckNode } from '../../../catalog/model/tree';
import { PriorityChoice } from '../PriorityChoice';

const node = (priorityCards?: [number, number, number]) =>
  ({ id: '4', ...(priorityCards ? { priorityCards } : {}) }) as DeckNode;

const draw = (n: DeckNode, chosen: Priority[] | null, onChange = vi.fn(), seenOff = false) => {
  render(<PriorityChoice node={n} chosen={chosen} seenOff={seenOff} onChange={onChange} />);
  return onChange;
};

const toggle = (p: number) => screen.getByRole('switch', { name: `Prioridad ${p}` });

describe('the priorities of an assessment', () => {
  it('content from before priorities, or with only 1, shows nothing', () => {
    const { container } = render(
      <PriorityChoice node={node()} chosen={[1, 2]} seenOff={false} onChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    draw(node([5, 0, 0]), [1, 2]);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('content with only 3, which comes by default, shows nothing either, even while the plan loads', () => {
    draw(node([0, 0, 40]), [1, 2, 3]);
    expect(screen.queryByRole('switch')).toBeNull();
    draw(node([0, 0, 40]), null);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('content with only 3 that the student turned off shows its switch, to turn it on again', async () => {
    const onChange = draw(node([0, 0, 40]), [1, 2]);
    expect(toggle(3)).not.toBeChecked();
    await userEvent.click(toggle(3));
    expect(onChange).toHaveBeenLastCalledWith([1, 2, 3]);
  });

  it('says so when a priority the student studied without choosing no longer comes by default', () => {
    draw(node([10, 0, 40]), [1, 2], vi.fn(), true);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Ya estudiaste tarjetas de la prioridad 3: sus repasos siguen, pero sus nuevas no salen mientras esté apagada.',
    );
  });

  it('the word takes the help’s place, which keeps the room of both: it comes late and moves nothing', () => {
    const help =
      'Las nuevas salen de las prioridades que elijas; lo que ya viste sigue saliendo a repaso. Siempre queda al menos una.';
    const word =
      'Ya estudiaste tarjetas de la prioridad 3: sus repasos siguen, pero sus nuevas no salen mientras esté apagada.';
    const room = () =>
      [...document.querySelectorAll('[aria-hidden="true"].invisible')].map((e) => e.textContent);
    const { rerender } = render(
      <PriorityChoice
        node={node([10, 0, 40])}
        chosen={[1, 2]}
        seenOff={false}
        onChange={vi.fn()}
      />,
    );
    const before = room();
    expect(before).toEqual([help, word]);
    expect(word.length).toBeLessThanOrEqual(help.length);
    rerender(
      <PriorityChoice node={node([10, 0, 40])} chosen={[1, 2]} seenOff onChange={vi.fn()} />,
    );
    expect(room()).toEqual(before);
    expect(screen.getAllByText(help)).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(word);
  });

  it('nor says it when the assessment has no cards of 3 any more', () => {
    draw(node([10, 5, 0]), [1, 2], vi.fn(), true);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a switch each, with its cards, on as chosen', () => {
    draw(node([1200, 1, 3]), [1, 3]);
    expect(screen.getByText('1.200 tarjetas')).toBeInTheDocument();
    expect(screen.getByText('1 tarjeta')).toBeInTheDocument();
    expect(screen.getByText('3 tarjetas')).toBeInTheDocument();
    expect([1, 2, 3].map((p) => (toggle(p) as HTMLInputElement).checked)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it('a priority the assessment has no cards of is not offered, nor counted as the one on', async () => {
    const onChange = draw(node([20, 0, 4]), [1, 2]);
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(screen.queryByRole('switch', { name: 'Prioridad 2' })).toBeNull();
    expect(screen.queryByText('0 tarjetas')).toBeNull();
    expect(toggle(1)).toBeDisabled();
    await userEvent.click(toggle(3));
    expect(onChange).toHaveBeenLastCalledWith([1, 2, 3]);
  });

  it('turning one on or off gives the new list, in order', async () => {
    const onChange = draw(node([3, 2, 1]), [1, 3]);
    await userEvent.click(toggle(2));
    expect(onChange).toHaveBeenLastCalledWith([1, 2, 3]);
    await userEvent.click(toggle(1));
    expect(onChange).toHaveBeenLastCalledWith([3]);
  });

  it('the last one on, and all while the plan loads, cannot be touched', () => {
    draw(node([3, 2, 1]), [2]);
    expect(toggle(2)).toBeDisabled();
    expect(toggle(1)).toBeEnabled();
  });

  it('while the plan loads, the default shows, still', () => {
    draw(node([3, 2, 1]), null);
    expect([1, 2, 3].map((p) => (toggle(p) as HTMLInputElement).checked)).toEqual([
      true,
      true,
      false,
    ]);
    for (const p of [1, 2, 3]) expect(toggle(p)).toBeDisabled();
  });
});
