# Avisos

El Quinto Ventrículo · © 2026 Nico Ulriksen · GNU Affero General Public License, versión 3 o posterior
(AGPL-3.0-or-later; el texto está en `LICENSE`). Se entrega sin ninguna garantía, en la medida en que lo permita la
ley (secciones 15 y 16 de la licencia). El material de estudio que muestra el sitio no es parte de este código ni
tiene esta licencia.

## Anki

Partes del código están adaptadas de Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd y colaboradores,
AGPL-3.0-or-later, y se modificaron para El Quinto Ventrículo en 2026: el planificador (`packages/srs`, salvo
`packages/srs/src/queue/siblings.ts`, que es propio), la búsqueda (`packages/anki-search`), las plantillas, cloze e
Image Occlusion (`packages/anki-render`, `apps/web/src/features/decks/`), la sesión de estudio
(`packages/study/src/reviewer/reducer.ts`, `packages/study/src/reviewer/history.ts`,
`packages/study/src/session.ts` y `packages/study/src/congrats.ts`) y la página de opciones de Anki, con sus filas de
formulario (`apps/web/src/shared/ui/form/`). Cada archivo adaptado lo dice en su encabezado
(`SPDX-License-Identifier`). Algunos textos en español vienen de las
traducciones de Anki, que según su LICENSE son una mezcla de BSD y dominio público.

## FSRS

`packages/srs/src/fsrs.ts` usa ts-fsrs (https://github.com/open-spaced-repetition/ts-fsrs, MIT, © Open Spaced
Repetition; su licencia va con el paquete y en `/third-party-licenses.txt`) y sigue a fsrs-rs
(https://github.com/open-spaced-repetition/fsrs-rs) en cómo completa los parámetros de versiones anteriores. El
aviso de fsrs-rs:

```
BSD 3-Clause License

Copyright (c) 2023, Open Spaced Repetition

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## KaTeX y mhchem

Las fórmulas de los artículos las dibuja KaTeX (https://github.com/KaTeX/KaTeX, MIT, © Khan Academy y colaboradores; su
licencia va con el paquete y en `/third-party-licenses.txt`), sin cambios. Las químicas usan su extensión mhchem,
adaptada por KaTeX de la de MathJax: © 2011-2015 The MathJax Consortium y © 2015-2018 Martin Hensel, Apache License 2.0
(http://www.apache.org/licenses/LICENSE-2.0).

## Review Heatmap

Los cálculos de «Días de estudio» (los tonos de cada día, el promedio diario, los días estudiados, las rachas y lo que
hay por repasar cada día; en `packages/study/src/heatmap.ts` y en `study_heatmap()` de la base de usuarios)
siguen las reglas del complemento «Review Heatmap» de Anki (https://github.com/glutanimate/review-heatmap,
© glutanimate, AGPL-3.0), sin copiar su código.

## El Rincón de la Gymkana

La corrección del modo de escribir el nombre de la gymkana (`packages/gymkana/src/answer.ts` y `words.ts`) está
portada de El Rincón de la Gymkana (su `app.js`), del mismo autor que este proyecto, y se publica aquí con esta
licencia. Se agregaron reglas: el nombre completo, tal como lo escribe la tarjeta, también vale; las palabras a cada
lado de «de» o «del» no se mezclan; lo que una coma dice de la disección («reclinada»), su origen o el número de un
nervio craneal se puede omitir; las palabras genéricas escritas tienen que estar en el nombre; y una respuesta que
nombra mejor otra estación de la gymkana es mala.

## Source Sans 3 (QV Sans)

El texto de los artículos usa un recorte de Source Sans 3 3.052R (https://github.com/adobe-fonts/source-sans), © 2023
Adobe (así lo dice la fuente; el archivo de licencia de la versión publicada dice 2010–2022), con el nombre reservado
«Source», bajo la SIL Open Font License 1.1. Como la licencia no deja usar ese nombre en una versión modificada, el
recorte se llama QV Sans (`apps/web/src/fonts/qv-sans-*.woff2`). El texto completo de la licencia va al final de
`/third-party-licenses.txt` del sitio (y en `apps/web/src/fonts/source-sans-OFL.txt` del código); cómo se hizo, en
`apps/web/src/fonts/README.md`.
