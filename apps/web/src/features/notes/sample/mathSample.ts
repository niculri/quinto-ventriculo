// A made-up article with a formula in every place the converter allows, and each kind that is drawn its own way.
// Test content, not study material.

import type { Note } from '@qv/schema';
import membrane from './membrane.svg';
import { sampleNote } from './sample';

const html = String.raw`<p>Un estanque de prueba tiene una profundidad <span class="math-inline">h</span> y un líquido de densidad <span class="math-inline">\rho=1\,200\un{kg/m^3}</span>. Su fondo soporta la presión <span class="math-inline">P=P_0+\rho g h</span>, con <span class="math-inline">P_0\approx1{,}0\cdot10^{5}\un{Pa}</span>; si la profundidad baja a la mitad, la parte del líquido baja a <span class="math-inline">\frac{1}{2}</span> de lo que era.</p>
<h2 id="la-ley-p-p-gh">1. La ley <span class="math-inline">P=P_0+\rho g h</span></h2><figure class="figure"><img src="${membrane}" alt="Un esquema con h = 2 m" width="720" height="380" loading="lazy" decoding="async"><figcaption>Un esquema con <span class="math-inline">h=2\un{m}</span> y <span class="math-inline">\frac{h}{2}=1\un{m}</span>.</figcaption></figure><p>La fórmula sola, al medio de su línea y al lado de una figura:</p><div class="math-block">P=\frac{F}{A}</div>
<p>El texto sigue después de la fórmula, y es largo a propósito, para que la figura de la derecha tenga algo al lado mientras se lee. La fuerza que hace el líquido crece con la profundidad: cada capa sostiene el peso de las que tiene encima, así que la de más abajo es la que más soporta, y por eso los muros de una represa son más gruesos en su base.</p><p>Otro párrafo de prueba, también largo, para que el pie de la figura quede por encima de la fórmula que sigue, que no cabe al lado de nada porque es ancha.</p>
<div class="math-block">F=\int_0^H P\,dA=\rho g w\left[Hy-\frac{y^2}{2}\right]_0^H=\rho g w\left(H^2-\frac{H^2}{2}\right)=\frac{1}{2}\rho g w H^2</div>
<h3 id="paso-a-paso">Paso a paso</h3><div class="math-block">\begin{aligned} \Delta P&amp;=\rho g h=(1\,200\un{kg/m^3})(10\un{m/s^2})(2\un{m})=24\,000\un{Pa} &amp;&amp; \text{(presión del líquido)}\\ \intertext{Con esa presión calculamos la fuerza en una tapa de radio $r$:} A&amp;=\pi r^2=\pi\,(0{,}10\un{m})^2=3{,}14\cdot10^{-2}\un{m^2} &amp;&amp; \text{(área, con } r=10\un{cm}\text{)}\\ F&amp;=\Delta P\,A=(24\,000\un{Pa})(3{,}14\cdot10^{-2}\un{m^2})\approx754\un{N}\\ P_1+\tfrac{1}{2}\rho v_1^2+\rho g y_1&amp;=P_2+\tfrac{1}{2}\rho v_2^2+\rho g y_2 &amp;&amp; \text{(una igualdad con sus dos lados largos)}\end{aligned}</div>
<h2 id="en-otros-lugares">2. En otros lugares</h2><ul>
<li>En una lista: <span class="math-inline">Q=A\,v</span>, el caudal.</li>
<li>Una reacción: <span class="math-inline">\ce{CH3COOH &lt;=&gt; CH3COO- + H+}</span>.</li>
<li>Con una fórmula en su línea:<div class="math-block">\vec{E}=\rojo{\frac{k\,q_1}{r_1^2}}\,\hat{\imath}-\azul{\frac{k\,q_2}{r_2^2}}\,\hat{\jmath}+\verde{a}+\naranjo{b}+\morado{c}</div>
</li>
</ul>
<table><thead><tr><th>Magnitud</th><th>Fórmula</th><th>Unidad</th></tr></thead><tbody><tr><td>Resistencia</td><td><span class="math-inline">R=\frac{8\eta L}{\pi r^4}</span></td><td><span class="math-inline">\mathrm{Pa\cdot s/m^3}</span></td></tr><tr><td>Valor absoluto</td><td><span class="math-inline">\lvert x\rvert</span></td><td>La de <span class="math-inline">x</span></td></tr></tbody></table>
<aside class="callout callout-ojo"><p class="callout-label">Ojo</p><p>En un recuadro, <span class="math-inline">r^4</span> crece mucho más que <span class="math-inline">r</span>:</p><div class="math-block">\frac{R_2}{R_1}=\left(\frac{r_1}{r_2}\right)^4</div>
</aside>
<div class="math-block">\ce{Zn^2+ ->[+ 2OH-] $\underset{\text{hidróxido}}{\ce{Zn(OH)2 v}}$ ->[+ 2OH-] $\underset{\text{complejo}}{\ce{[Zn(OH)4]^2-}}$}</div>`;

export const mathSampleNote: Note = {
  ...sampleNote,
  id: 'AP-XX-C0-02',
  slug: 'formulas-de-prueba',
  title: 'Fórmulas de prueba',
  html,
  toc: [
    { anchor: 'la-ley-p-p-gh', title: '1. La ley P = P₀ + ρgh', level: 2 },
    { anchor: 'paso-a-paso', title: 'Paso a paso', level: 3 },
    { anchor: 'en-otros-lugares', title: '2. En otros lugares', level: 2 },
  ],
};
