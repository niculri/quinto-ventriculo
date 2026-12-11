// Tests the back of a card with its image in front: the covered copy becomes the original in its place, and the panel
// below, which repeated it, is hidden, as the template's script does in Anki.
import { describe, expect, it } from 'vitest';
import { uncoverFrontImage } from '../uncoverFrontImage';

const SCRIPT =
  "<script>(function(){var f=document.querySelector('.pregunta .imagen img, .texto-cloze .imagen img')," +
  "p=document.querySelector('.extras .imagen-panel'),i=p&&p.querySelector('img');if(k<2)return;})();</script>";

function back(front: string, panel: string, { script = SCRIPT, cloze = false } = {}) {
  const question = cloze
    ? `<div class="texto-cloze">Pregunta<div class="imagen"><img src="${front}"></div></div>`
    : `<div class="pregunta">Pregunta<div class="imagen"><img src="${front}"></div></div><hr id="answer">` +
      '<div class="respuesta">Respuesta</div>';
  return (
    `<div class="contenedor">${question}<div class="extras">` +
    `<div class="panel imagen imagen-panel">${panel}</div><div class="botones"></div></div>${script}</div>`
  );
}

const frontSrc = (html: string) => /class="imagen"><img src="([^"]*)"/.exec(html)?.[1];
const panelHidden = (html: string) =>
  html.includes('<div class="panel imagen imagen-panel" hidden>');

describe('uncoverFrontImage', () => {
  it('a covered copy of the same figure is uncovered in its place and the panel is hidden', () => {
    for (const covered of [
      'lamina_10_rotulos_tapada.png',
      'lamina_10_rotulos_tapados.png',
      'lamina_10_rotulos_sin_x.png',
    ]) {
      const out = uncoverFrontImage(back(covered, '<img src="lamina_10_rotulos.png">'));
      expect([frontSrc(out), panelHidden(out)]).toEqual(['lamina_10_rotulos.png', true]);
    }
  });

  it('works on a cloze, and on the same file shown twice', () => {
    const out = uncoverFrontImage(
      back('corte_axial_1.png', '<img src="corte_axial_1.png">', { cloze: true }),
    );
    expect([frontSrc(out), panelHidden(out)]).toEqual(['corte_axial_1.png', true]);
  });

  it('reads the names as the browser does: entities, URL encoding, folders and extensions', () => {
    const out = uncoverFrontImage(
      back('fig%201_a&amp;b_tapada.png', '<img src="media/fig 1_a&amp;b.webp">'),
    );
    expect([frontSrc(out), panelHidden(out)]).toEqual(['media/fig 1_a&amp;b.webp', true]);
  });

  it('keeps both when they are different figures', () => {
    for (const [front, below] of [
      ['lamina_10_rotulos.png', 'lamina_10_rotulos_numerados.png'],
      ['corte_tapada.png', 'corte.png'],
      ['atlas_cap9_9-6c_bronquios_tapada.png', 'atlas_cap9_9-9_etapas.png'],
    ] as const) {
      const html = back(front, `<img src="${below}">`);
      expect(uncoverFrontImage(html)).toBe(html);
    }
  });

  it('keeps both when the panel has no image or more than one', () => {
    for (const panel of ['', '<img src="a_b.png"><img src="a_b_2.png">']) {
      const html = back('a_b_tapada.png', panel);
      expect(uncoverFrontImage(html)).toBe(html);
    }
  });

  it('changes nothing when the template has no such script', () => {
    const html = back('a_b_tapada.png', '<img src="a_b.png">', { script: '' });
    expect(uncoverFrontImage(html)).toBe(html);
  });

  it('changes nothing without an image in front', () => {
    const html = back('x', '<img src="a_b.png">').replace(/<div class="imagen">.*?<\/div>/, '');
    expect(uncoverFrontImage(html)).toBe(html);
  });

  it('changes nothing without a question, without a panel, or with a name the browser cannot read', () => {
    const noQuestion = back('a_b_tapada.png', '<img src="a_b.png">').replace(
      '<div class="pregunta">',
      '<div class="otra">',
    );
    const noPanel = back('a_b_tapada.png', '').replace(' imagen-panel', '');
    const badName = back('a_b%E0%A4%A_tapada.png', '<img src="a_b.png">');
    for (const html of [noQuestion, noPanel, badName]) expect(uncoverFrontImage(html)).toBe(html);
  });

  it('reads a question that runs to the end of the back', () => {
    const html =
      '<div class="pregunta">Pregunta<div class="imagen"><img src="a_b_tapada.png"></div></div>' +
      `<div class="panel imagen imagen-panel"><img src="a_b.png"></div>${SCRIPT}`;
    const out = uncoverFrontImage(html);
    expect([frontSrc(out), panelHidden(out)]).toEqual(['a_b.png', true]);
  });
});
