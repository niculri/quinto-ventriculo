// Tests the index of a page: it follows the headings the page has, in the right column and in a narrow screen's bar.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { PageIndex } from '../PageIndex';
import { RailContext } from '../Rail';

let column: HTMLElement;
afterEach(() => column.remove());

function Page({ bar, days }: { bar: boolean; days: string[] }) {
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <PageIndex content={contentRef} bar={bar} />
      <div ref={contentRef}>
        {days.map((d) => (
          <section key={d}>
            <h2 id={d}>{d}</h2>
            <h3 id={`${d}-1`}>{d} uno</h3>
            <h3>sin ancla</h3>
          </section>
        ))}
      </div>
    </>
  );
}

function show(bar: boolean, days: string[]) {
  column = document.createElement('aside');
  document.body.append(column);
  const at = (list: string[]) => (
    <MemoryRouter>
      <RailContext value={column}>
        <Page bar={bar} days={list} />
      </RailContext>
    </MemoryRouter>
  );
  const r = render(at(days));
  return { change: (list: string[]) => r.rerender(at(list)) };
}

const links = () =>
  within(column)
    .queryAllByRole('link')
    .map((a) => a.getAttribute('href'));

describe('PageIndex', () => {
  it('lists the headings with an id, also those that arrive later', async () => {
    const page = show(false, ['lunes']);
    expect(links()).toContain('#lunes');
    expect(within(column).getByRole('navigation', { name: 'Índice de la página' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Índice/ })).toBeNull();
    expect(within(column).queryByRole('progressbar')).toBeNull();
    await act(async () => {
      page.change(['lunes', 'martes']);
      await Promise.resolve();
    });
    expect(links()).toContain('#martes');
  });

  it('a page without sections yet shows nothing', () => {
    show(true, []);
    expect(column).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: /Índice/ })).toBeNull();
  });

  it('with the bar, a narrow screen opens the whole index, which Escape closes', async () => {
    show(true, ['lunes']);
    const bar = screen.getByRole('button', { name: /Índice/ });
    await userEvent.click(bar);
    expect(bar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('link', { name: 'lunes uno' }).length).toBeGreaterThan(0);
    await userEvent.keyboard('{Escape}');
    expect(bar).toHaveAttribute('aria-expanded', 'false');
  });
});
