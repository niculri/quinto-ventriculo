# El Quinto Ventrículo (código)

Responde en español. El código, la API, las rutas, las tablas, las variables y los comentarios van en inglés; la
interfaz y los textos para personas, en español.

Este repositorio es público (AGPL-3.0-or-later) y tiene solo el código. Lo del autor (decisiones, planes, chats,
contenido) está en un repositorio privado aparte; si existe `CLAUDE.local.md` (sin seguimiento), lo carga.

## Reglas
- **Nada de secretos** en el repositorio: claves, tokens, `.env*`, `.mcp.json` ni valores de producción que no estén ya
  en la web. Nunca imprimas un secreto.
- **Nada de material de estudio** (texto de apuntes, tarjetas, preguntas, láminas, fotos, figuras de libros) ni datos
  de personas reales (correos, nombres de alumnos o docentes): las pruebas usan datos inventados. Lo que necesite el
  material real va en una prueba que se salta sin el repositorio privado (`privateMaterial()` de `@qv/importer`).
- Lo que se adapte de Anki u otro proyecto lleva el encabezado SPDX y la atribución, como `packages/srs/src/card.ts`,
  y se anota en `NOTICE.md` (con el aviso de su licencia, si no es la AGPL).
- `content/`, `docs/`, `tests/` y `.claude/` (salvo `settings.json`) están ignorados a propósito: son del repositorio
  privado. No los saques del `.gitignore` sin el sí del dueño.
- Interfaz: nada se mueve al navegar, tocar o cargar; interruptores para on/off; `shared/ui/Select` para listas; nunca
  `prompt` ni `confirm` del navegador.

## Arquitectura
- **Capas, en un solo sentido.** En la web: `shared` (`shared/ui`, `shared/lib`, `shared/hooks`) → features de
  datos (`catalog`, `progress`, `usage`) → features de página → `app/` (router, providers, guardas, redirecciones
  viejas, el marco de la app y la composición de servicios). `shared` no importa features ni `app`; una feature no importa `app`;
  una feature de datos no importa features de página. Cada feature que usa un repositorio declara su puerto y su hook
  en `features/<x>/api/` (`useStudyRepository()`…); `app/ServicesProvider.tsx` solo los compone y los provee. Dentro de una
  feature (cuando existan): `pages` → `components` → `hooks` → `api` → `model`, nunca al revés. Una función vive en
  la capa más baja posible: si no usa React ni red, es dominio y va a `model/` o a un paquete.
- **La API (`apps/api/src`):** `worker.ts` compone las piezas de producción y `app.ts` solo monta: `middleware/` (sesión,
  acceso, vista previa, administrador, ramos apagados), `routes/` (una por dominio; `routes/admin/` el panel), `services/`
  (lo que un handler hacía además de responder), `ports/` (las interfaces, con su implementación nula) y `adapters/`
  (`supabase/`, `cloudflare/`, `memory/`). Una parte opcional se pasa a `createApp` como `AppOptions`;
  `resolveDependencies` la completa con su implementación nula, así que las rutas no usan `!` ni preguntan si existe;
  lo que debe cambiar la respuesta cuando falta una parte (el 404 del panel, `/health/deep`, no contar una apertura)
  lo decide `deps.configured`, no la identidad del objeto. Una ruta usa un puerto, nunca un adaptador; un adaptador
  no importa una ruta (ESLint lo impone en los `import`, no en un `import()`).
- **Paquetes:** ninguno importa de `apps/*`; los paquetes hoja (`srs`, `quiz`, `gymkana`, `math`, `anki-search`,
  `anki-render`, `anki-format`) no importan otro `@qv/*`.
- **Frontera de datos:** `@supabase/*` (también con `import()`) y un `fetch` a `/rest/v1` solo en los adaptadores: los
  `api/repository/supabase*.ts` de las features (no los `types`, `port`, `memory` ni `index` de esa carpeta),
  `features/session/api/service.ts`, `app/ServicesProvider.tsx`, los archivos de `apps/api/src/adapters/supabase/` (y el PostgREST
  falso de las pruebas, `apps/api/src/test/postgrest.ts`; lo nombra `SUPABASE_ADAPTERS` en `eslint.config.js`) y
  `packages/importer/src/targets/contentDatabase.ts`; un `import type`
  vale en cualquier lado. El contenido va por la API; los datos del usuario, por esos repositorios. Los clientes van
  tipados con el `Database` de `@qv/db-types` (`/users`, `/content`), que genera `npm run db:types` desde las
  migraciones en PGlite; `db/tests/__tests__/dbTypes.contract.integration.test.ts` falla si quedó viejo. Lo que la base da como `jsonb` (y las filas
  con uniones) se lee con `fromDatabase` y su contrato de `@qv/schema/user` o `/content`, nunca con `as` (lo prohíbe
  `qv/no-cast-on-data`), y cada contrato corre contra el SQL en `db/tests/__tests__/*.contract.integration.test.ts`; los rechazos de la
  base se reconocen solo con `databaseError()` de `@qv/schema/database`.
- **Importador** (`packages/importer/src`): `cli/` es lo único que lee la línea de comandos e imprime; arma el paquete
  `bundle/` (sus piezas: `notes/`, `decks/`, `quizzes/` con el `test.json` validado con zod, `taxonomy/` con `checks/`,
  `manifest/`, `media/`, `policy/`) y lo escribe un destino de `targets/` (`folder`, `cloud`, `r2`, `content-database`).
  Lo que se decide sin tocar disco ni red (qué cambió, qué no puede cambiar una importación parcial, qué índices
  escribir) está en `sync/plan.ts`, común a los dos destinos; esas carpetas no importan `targets/` ni `cli/` (lo impone
  ESLint). Lo que la persona tiene que arreglar es un `ImportError` con su `kind` (`ImportError.ts`).
- **Contrato web ↔ API:** rutas (`API_ROUTES`, y `apiPaths` para pedirlas), códigos de error (`ErrorCode`), la
  cabecera de la vista previa y lo que acepta cada ruta (`requests.ts`) viven en `@qv/schema/http`. La API valida toda
  entrada con esos schemas y cada respuesta JSON lleva `satisfies` de su schema (los cuerpos que pasan como stream no
  se parsean). `apps/api/src/__tests__/routes.contract.integration.test.ts` y `apps/web/src/app/__tests__/apiRoutes.contract.integration.test.ts` fallan si una ruta queda en un
  solo lado; `apps/api/src/__tests__/inputs.contract.integration.test.ts` fija cómo responde la API a cada entrada.
- **Umbrales** (sin contar líneas vacías ni comentarios, y sin pruebas ni `scripts/`): la meta es 300 líneas por archivo y 80
  por función; el lint solo marca desde 350 y 90, y nadie rehace un archivo por pasarse unas líneas: se parte cuando
  mezcla responsabilidades. Complejidad cognitiva 15. Excepciones permanentes, con un criterio cada una (en `eslint.config.js`): lo
  portado de Anki en un paquete que conserva la forma del original, y las páginas que son solo texto fijo.
- **Sin ciclos de imports**, ni entre archivos ni entre las carpetas de primer nivel de la web (`features/<x>`, `app`,
  `shared/<x>`): `npm run deps` falla con un ciclo que no esté en `.import-cycles.json`, y también si ese
  archivo ganó ciclos respecto de `origin/main`. `npm run deps:baseline` lo rehace, pero solo sirve para sacar los
  ciclos que ya se rompieron: uno nuevo no se agrega, se rompe.
- **Nombres de archivo** (`qv/file-name`, en todo el repositorio): un componente o una clase, `PascalCase`
  (`AppShell.tsx`, `SaveQueue.ts`; una función con nombre en `PascalCase` es un componente aunque no tenga JSX); un
  hook, `useCamelCase.ts`; todo lo demás (lógica, datos, rutas, servicios, contextos), `camelCase.ts`
  (`queryClient.ts`, `supabaseSettings.ts`). Nada de kebab-case, guiones bajos ni puntos en el nombre; un `.tsx` solo si
  tiene JSX. Un archivo que exporta una sola cosa (una clase, un componente o un hook) se llama como ella; uno con varios
  componentes lleva el nombre de su grupo, y uno que exporta un componente no es `camelCase`. Quedan fuera, con su razón
  en `eslintFileNames.js`, los `*.d.ts`, los archivos de configuración que una herramienta busca por nombre y
  `apps/web/public/error-report.js`, que se sirve en una URL que las páginas ya cargadas piden.
- **Nombres de las pruebas** (`npm run test-names`, en `npm run check` y la CI): toda prueba va en
  `__tests__/` junto a lo que prueba, en todos lados (`packages/*/src/**/__tests__/`, `apps/*/src/**/__tests__/`,
  `db/tests/__tests__/`), y se llama como el archivo que prueba (`shared/ui/Toast.tsx` →
  `shared/ui/__tests__/Toast.test.tsx`). El nombre dice la capa:
  - **Unitaria, `X.test.ts(x)`:** una función, un hook o un componente, solo con memoria. Si abre un archivo, un proceso o una
    conexión, aunque sea dentro de un paquete que usa, falla y dice por qué. Datos inventados y chicos.
  - **De integración, `<flujo>.integration.test.ts(x)`:** varias piezas juntas, con lo que la prueba levanta y bota (una base,
    una carpeta temporal, un servidor en `localhost`). Si compara dos lados que tienen que calzar (la web contra la API, un
    repositorio en memoria contra el SQL), `<nombre>.contract.integration.test.ts(x)`.
  - **De extremo a extremo, `X.spec.ts`,** con Playwright, en `apps/web/e2e/`.
  - Lo que revisa el contenido real del autor no es una prueba del código: `<nombre>.content.ts` (`npm run test:content`, una
    vez al día desde el privado).

  `npm run test:unit` y `npm run test:integration` corren cada capa. Un archivo
  de datos de pruebas (goldens, fixtures) puede quedarse en la carpeta `test/` de su paquete.
- **Las pruebas dan siempre lo mismo.** `packages/test-setup` corre antes de cada archivo de Vitest: todas parten el mismo
  lunes a mediodía en hora de Chile (también las bases en memoria), `Math.random` y `crypto` dan una serie que solo depende
  del archivo y de la prueba, solo responde este computador (`localhost`) y, al terminar cada archivo, se cancela lo
  que quedó esperando (un `setInterval` sin parar es una falla). Una prueba no espera un rato ni mide segundos (`qv/no-test-wait`): espera lo que mira
  (`findBy…`, `waitFor`), mueve el reloj (`vi.advanceTimersByTimeAsync`, `moveClock`) o deja correr lo que está en cola
  (`nextTurn`).
- **Una prueba que falla a veces es una falla.** Cada noche `watch.yml` corre todas diez veces, en otro orden cada vez, y avisa
  por correo con la semilla para repetirla; las nuevas o cambiadas de una rama `ship/` se repiten antes de entrar a `main`
  (`npm run repeat`). Mientras se arregla la causa, una prueba puede esperar en `quarantine.json` (`file`, `test` con sus
  grupos unidos por « > », `since` y `pending`): máximo 3 y 7 días, y al octavo la CI falla (`npm run quarantine`).
- **Foto del esquema:** `db/users/schema/` y `db/content/schema/` guardan lo que dejan las migraciones en `public`, un
  archivo por función y por tabla agrupados por dominio. Se generan con `npm run db:schema` y
  `db/tests/__tests__/schemaSnapshot.contract.integration.test.ts` falla si una migración cambia algo y no se rehízo; un objeto nuevo se
  ubica en `db/scripts/schema/domains.ts`. `npm run db:schema:compare -- <users|content> --url-env VARIABLE` compara una
  base real (solo lectura, con `psql`) con la foto. Los helpers de las pruebas de la base están en `db/tests/helpers/`.
- **El estudio es un reductor puro: la hora va en la acción.** `studyReducer` de `@qv/study` no llama a `Date.now()` ni a
  `setTimeout`: cada acción trae su `now`, y lo que hay que guardar sale como órdenes numeradas en su bandeja, que un
  efecto del hook pasa a la `SaveQueue`. La pantalla recibe datos y `dispatch`, nunca un objeto mutable que lea mientras
  dibuja.
- **El compilador de React está encendido** (`apps/web/build/reactCompiler.ts`, en el build y en Vitest): sin
  `useMemo`, `useCallback` ni `memo` (lo impone ESLint): si algo parece necesitarlos, se arregla la causa (estado
  derivado, lógica no reactiva en un efecto → `useEffectEvent`, cálculos después de los hooks). 0 componentes ni hooks sin compilar: `apps/web/build/__tests__/reactCompiler.integration.test.ts` falla con uno
  que el compilador salte (un hook condicional, un `try … finally`, un `eslint-disable` de `react-hooks/exhaustive-deps`)
  y con un `"use no memo"`, que nunca se deja.
- **Lo que viene de afuera se pasa como valor.** Una llamada sin argumentos que lee algo externo (la hora,
  `localStorage`) dentro de un componente o hook el compilador la guarda una sola vez: léela en un efecto o con lo que
  la hace nueva (`readClock(...causas)`) y pásala como valor a la función pura. Una dependencia que no se lee no se
  deja como `void x`: el compilador la descarta.
- **Textos de la interfaz** (`qv/no-literal-text` y `qv/strings-location`): lo que lee una persona (texto en JSX,
  `aria-label`, `title`, `placeholder`, `alt`, `label`…) sale del archivo de textos del componente o módulo que lo
  muestra: `strings/<Nombre>.strings.ts` en la misma carpeta que `<Nombre>.tsx` (`components/strings/UserMenu.strings.ts`
  para `components/UserMenu.tsx`, `hooks/strings/useSignIn.strings.ts` para `hooks/useSignIn.ts`), un objeto `as const` con
  funciones para lo que lleva números o nombres. Lo que usan varios componentes de una feature queda en el archivo de
  textos del más bajo de ellos (los demás lo importan); lo común a varias features, en `shared/strings/`. Un archivo de
  un componente que no carga al inicio (`ImageViewer`) lleva el suyo, para no sumarlo al arranque. Las pruebas siguen
  buscando el texto literal. Lo impone `qv/no-literal-text`, salvo en las pruebas, las páginas de texto fijo y las
  respuestas de las preguntas frecuentes de la portada: ve también las props de texto de los componentes, las listas
  de textos (`columns`, `items`…), los argumentos de `plural` y lo que se lee como texto en los argumentos de otra
  función que se renderiza; las listas viven en `LITERAL_TEXT` de `eslintLiteralText.js`. `qv/strings-location` exige
  que un `X.strings.ts` esté en una carpeta `strings/` con su `X.ts(x)` en la de arriba, y que no quede ningún
  `strings.ts` suelto.
- **Trinquete:** todas las reglas están en `error`; lo que ya las violaba está en `eslint-suppressions.json`. Por cada
  regla, las supresiones de ese archivo más los `eslint-disable` en línea no pueden subir respecto de `origin/main`:
  `npm run suppressions` (en `npm run check` y la CI). Un `eslint-disable` que ya no silencia nada es
  un error. Al arreglar algo, `npx eslint . --prune-suppressions` (si queda una supresión sobrante, `npm run lint`
  falla). Mover un archivo con supresiones obliga a anotarlas de nuevo, pero ninguna regla puede subir. Una regla que
  se enciende por primera vez puede empezar con deuda: se anota su cifra en `eslintSuppressionsStart.json`, cuenta
  una sola vez (la rama de comparación no debe tener nada de esa regla) y solo si el mismo cambio toca la configuración
  de ESLint o las dependencias; desde ahí la regla baja como las demás. Nunca con un `eslint-disable`.
- **Herramientas estrictas:** ESLint con `strictTypeChecked` y `stylisticTypeChecked` de typescript-eslint y el preset
  `recommended-type-checked` de `@eslint-react/eslint-plugin` en la web (los desvíos, con su razón, están en
  `eslint.config.js`); `exactOptionalPropertyTypes` en todos los paquetes (un `x?: T` no recibe `undefined`: si de verdad
  se pasa, el tipo dice `x?: T | undefined`); el formato lo hace solo Biome, también el de lo que se genera
  (`db/scripts/dbTypes.ts`).
- **En la raíz de `apps/web/src`** solo van `main.tsx` (la entrada, que nadie importa) y los tipos de Vite: otro archivo
  ahí no tiene capa y es un error.
- **Comentarios:** cada archivo empieza con un comentario breve (una o dos líneas) que dice qué hace; en los portados,
  después de la cabecera SPDX. Dentro, solo se comenta una función difícil o cuyo nombre no basta, diciendo qué hace o
  por qué es así. Nada de historia (pasos, revisiones, fechas, quién lo pidió) ni comentarios que repiten el código.
- `npm run knip` lista archivos, exports y dependencias sin uso, y falla si hay alguno (en `npm run check` y la
  CI); `npm run coverage`, la cobertura (100 %). Las reglas de comentarios son `qv/file-header` y
  `qv/no-history-comments`, de `packages/eslint-plugin` (también leen CSS, YAML, shell y JSON con comentarios), junto
  a `qv/no-cast-on-data` y `qv/no-literal-text`.

## Antes de subir un cambio
Las pruebas corren en GitHub, salvo la cobertura, que además se mide antes de cada push. Un cambio sube a una rama `ship/<nombre>`: la CI corre todo
(tipos, lint, trinquetes, nombres, cuarentena, knip, formato, Vitest al 100 %, e2e, repeticiones y compilación) y, si queda en verde, la rama entra
sola a `main` y se borra. Si `main` avanzó mientras tanto, se suma a la rama y se vuelve a subir. El hook `pre-push`, en
todo push a cualquier rama:
- detiene el que traiga algo privado: si el privado tiene `tests/prohibidos.txt`, uno de esos patrones en cualquiera de sus
  commits (`.githooks/forbidden.mjs`);
- si cambia código, corre Vitest entero con cobertura (unos 3 minutos) y lo detiene bajo el 100 % o con una prueba que falla
  (`.githooks/coverage.sh`). Mide la carpeta, así que todo tiene que estar en un commit; lo que ya pasó no se mide de nuevo.

No uses `--no-verify` para saltarlo.
