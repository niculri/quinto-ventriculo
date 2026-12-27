// Tests an article with formulas as the page shows it: drawn before it appears, read in the viewer and reported.
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeApi } from '../../../test/fakes/api';
import { NOTE } from '../../../test/fixtures/note';
import { renderApp } from '../../../test/render';
import { readSelection } from '../model/selection';

const PATH = '/semesters/2/courses/biologia-celular/notes/11-traduccion';
const math = (tex: string) => `<span class="math-inline">${tex}</span>`;
const HTML =
  `<h2 id="ley">La ley ${math('P=P_0')}</h2><p id="uno">Con ${math('x^2')} hoy.</p>` +
  `<p id="dos">Sin nada.</p><div class="math-block">\\begin{aligned}a&amp;=b\\end{aligned}</div>` +
  `<figure class="figure"><img src="/api/media/a.webp" alt="Una figura"><figcaption>Con ${math('h_1')}</figcaption></figure>`;

async function open() {
  const { container } = renderApp(PATH, {
    api: fakeApi({ note: async () => ({ ...NOTE, html: HTML }) }),
  });
  await screen.findByRole('heading', { level: 1, name: 'Traducción' });
  return container.querySelector<HTMLElement>('.note-body')!;
}

function select(el: Element) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

afterEach(() => document.getSelection()?.removeAllRanges());

describe('an article with formulas', () => {
  it('appears with them drawn, with their MathML, and a calculation in steps', async () => {
    const body = await open();
    expect(body.querySelectorAll('.math-inline > .katex math')).toHaveLength(3);
    expect(body.querySelectorAll('.math-steps > .math-step')).toHaveLength(1);
  });

  it('the viewer’s caption reads them as text', async () => {
    const body = await open();
    fireEvent.click(body.querySelector('figure img')!);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Con h₁');
  });

  it('a passage that is reported has their LaTeX, and its section reads as text', async () => {
    const body = await open();
    select(body.querySelector('#uno')!);
    expect(readSelection(body)).toMatchObject({
      quote: { exact: 'Con $x^2$ hoy.' },
      section: 'ley',
      sectionTitle: 'La ley P = P₀',
    });
  });

  it('from a part of a formula on, the words around it do not repeat it', async () => {
    const body = await open();
    const drawn = body.querySelector('#uno .katex-html')!;
    const range = document.createRange();
    range.setStart(drawn, 0);
    range.setEnd(body.querySelector('#uno')!.lastChild!, 4);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    expect(readSelection(body)!.quote).toEqual({ exact: '$x^2$ hoy', prefix: 'Con ', suffix: '.' });
  });

  it('one on its own line has no words around it: the paragraphs beside it are other blocks', async () => {
    const body = await open();
    select(body.querySelector('.math-part')!);
    expect(readSelection(body)!.quote).toEqual({
      exact: '$$\\begin{aligned}a&=b\\end{aligned}$$',
    });
  });
});
