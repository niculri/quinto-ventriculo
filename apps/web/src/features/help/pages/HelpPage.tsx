// The help page: how to use the site, how studying differs from Anki, the boxes of the articles, shortcuts, search
// tips, the news and its bell, progress and what to do when something fails.
import { Link } from 'react-router';
import { CALLOUT_LABELS } from '@qv/schema';
import { ContactLink } from '../../../shared/ui/ContactLink';
import { HowToUse } from '../components/HowToUse';
import { keys } from '../../../shared/ui/keys';
import { useTitle } from '../../../shared/hooks/useTitle';
import { page } from '../../../shared/ui/styles';
import { paths } from '../../../shared/lib/paths';
import { Breadcrumbs } from '../../../shared/ui/Breadcrumbs';
import { Play } from 'lucide-react';

const CALLOUTS: { type: string; explanation: string }[] = [
  {
    type: 'datos',
    explanation: 'Al comienzo de cada clase: lo esencial en pocas líneas, para repasar rápido.',
  },
  {
    type: 'profe',
    explanation:
      'Un aviso del docente sobre la prueba, con el año de la clase: en otros años puede cambiar.',
  },
  {
    type: 'question',
    explanation:
      'En los seminarios, cada pregunta de la guía va escrita así, y su respuesta viene justo debajo.',
  },
  { type: 'clave', explanation: 'El resumen de lo que no se puede olvidar de la sección.' },
  {
    type: 'ojo',
    explanation: 'Confusiones típicas y diferencias entre fuentes que no son un error claro.',
  },
  {
    type: 'error',
    explanation: 'Un error de una diapositiva, del audio o de un libro, con lo correcto.',
  },
  {
    type: 'clinica',
    explanation: 'Enfermedades, fármacos o toxinas que se explican con lo que estás leyendo.',
  },
  {
    type: 'libro',
    explanation:
      'Extras de los libros del curso que amplían lo de la clase. Terminan con la fuente.',
  },
  {
    type: 'video',
    explanation: 'Lo que agrega un video complementario (de otro año o una cápsula).',
  },
  { type: 'preparado', explanation: 'Fotos de disección real, al final de la sección.' },
];

const SHORTCUTS: [string, string][] = [
  [keys('Ctrl+K'), 'Abrir el buscador desde cualquier página'],
  ['/', 'También abre el buscador'],
  ['↑ ↓  y  Enter', 'Moverse entre resultados y abrir uno'],
  ['Esc', 'Cerrar el buscador o una imagen ampliada'],
];

const STUDY_SHORTCUTS: [string, string][] = [
  ['Espacio  o  Enter', 'Mostrar la respuesta; con la respuesta a la vista, «Bien»'],
  ['1  y  2', '«Otra vez» y «Bien» (con los 4 botones, del 1 al 4)'],
  [keys('Ctrl+Z'), 'Deshacer lo último de esta sesión de estudio'],
  ['-', '«Saltar por hoy» (en el modo avanzado, enterrar la tarjeta)'],
  ['@', '«No mostrar más» (en el modo avanzado, suspender la tarjeta)'],
];

const link = 'text-brand underline';

export function HelpPage() {
  useTitle('Ayuda');
  return (
    <div className={page}>
      <Breadcrumbs items={[{ label: 'Inicio', to: paths.home }, { label: 'Ayuda' }]} />
      <h1 className="font-serif text-3xl font-semibold tracking-tight">Ayuda</h1>
      <p className="mt-2 text-muted">
        Todo lo que hay que saber para sacarle partido a El Quinto Ventrículo.
      </p>

      <section className="mt-10" aria-labelledby="steps">
        <h2 id="steps" className="mb-4 font-serif text-xl font-semibold">
          En tres pasos
        </h2>
        <HowToUse />
      </section>

      <StudySection />

      <section className="mt-12" aria-labelledby="callouts">
        <h2 id="callouts" className="font-serif text-xl font-semibold">
          Los recuadros de los apuntes
        </h2>
        <p className="mt-2 text-muted">
          Cada clase y cada seminario es un artículo: arriba, el número de la clase, quién la dio,
          el semestre y el año. Debajo, «Código, fechas y fuentes» abre el código del artículo con
          su versión (por ejemplo, QV-BC-C2-08.2: la versión sube cada vez que el artículo se
          corrige), cuándo se creó y se actualizó, y de dónde sale todo. Al final vienen el resumen
          y «Ponte a prueba», con las preguntas de práctica de esa materia. En el texto, el ícono y
          el nombre de cada recuadro dicen qué tipo de información es.
        </p>
        <div className="note-body mt-6 grid gap-x-6 sm:grid-cols-2">
          {CALLOUTS.map((c) => (
            <aside
              key={c.type}
              className={`callout callout-${c.type}`}
              style={{ margin: '0.6rem 0' }}
            >
              <p className="callout-label">{CALLOUT_LABELS[c.type]}</p>
              <p>{c.explanation}</p>
            </aside>
          ))}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="shortcuts">
        <h2 id="shortcuts" className="font-serif text-xl font-semibold">
          Atajos de teclado
        </h2>
        <ShortcutList shortcuts={SHORTCUTS} />
        <h3 className="mt-6 font-semibold">Al estudiar tarjetas</h3>
        <ShortcutList shortcuts={STUDY_SHORTCUTS} />
      </section>

      <section className="mt-12" aria-labelledby="search-tips">
        <h2 id="search-tips" className="font-serif text-xl font-semibold">
          Cómo buscar mejor
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted">
          <li>No importan los acentos ni las mayúsculas: «nucleolo» encuentra «nucléolo».</li>
          <li>Basta el comienzo de la palabra: «transcrip» encuentra «transcripción».</li>
          <li>Con varias palabras, aparecen las secciones que tienen todas.</li>
          <li>Haz clic en una figura para verla en grande.</li>
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="news">
        <h2 id="news" className="font-serif text-xl font-semibold">
          Novedades y la campana
        </h2>
        <p className="mt-3 leading-relaxed text-muted">
          Cuando se publica material nuevo o cambia algo de tus ramos, aparece un aviso en{' '}
          <Link to={paths.news} className={link}>
            Novedades
          </Link>
          . La campana de la barra de arriba, junto a tu nombre, muestra un punto mientras haya algo
          que no has visto, y al abrirla ves los últimos avisos. Cada aviso lleva a la clase o al
          certamen de que habla.
        </p>
      </section>

      <section className="mt-12" aria-labelledby="progress">
        <h2 id="progress" className="font-serif text-xl font-semibold">
          Tu avance
        </h2>
        <p className="mt-3 leading-relaxed text-muted">
          Lo que respondes en las tarjetas se guarda en tu cuenta, con tus opciones de estudio (en
          «Opciones», en el menú de tu cuenta). Los apuntes no guardan hasta dónde leíste. Solo tú
          puedes ver tu avance.
        </p>
      </section>

      <TroubleSection />
    </div>
  );
}

function ShortcutList({ shortcuts }: { shortcuts: [string, string][] }) {
  return (
    <dl className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
      {shortcuts.map(([key, what]) => (
        <div key={key} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
          <dt>
            <kbd className="rounded border border-border bg-surface-2 px-2 py-0.5 font-sans text-xs">
              {key}
            </kbd>
          </dt>
          <dd className="text-right text-muted">{what}</dd>
        </div>
      ))}
    </dl>
  );
}

function StudySection() {
  return (
    <section className="mt-12" aria-labelledby="cards">
      <h2 id="cards" className="font-serif text-xl font-semibold">
        Las tarjetas: lo que cambia respecto de Anki
      </h2>
      <p className="mt-2 leading-relaxed text-muted">
        Las tarjetas se programan con FSRS, uno de los algoritmos de Anki, pero el sitio parte en un
        modo más simple, con menos botones y opciones.
      </p>
      <dl className="mt-4 space-y-4 leading-relaxed">
        <div>
          <dt className="font-semibold">Dos botones</dt>
          <dd className="text-muted">
            Intenta acordarte, muestra la respuesta y elige «Otra vez» si no te la sabías o «Bien»
            si te la sabías. Si prefieres los cuatro de Anki, enciende «Mostrar los 4 botones» en
            Opciones → Anki general.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Tú eliges qué estudiar</dt>
          <dd className="text-muted">
            Todo parte desactivado. En la página de Anki de cada certamen, enciende lo que estás
            viendo en clases y empezarán a salir sus tarjetas nuevas: cada tema de una semana tiene
            su interruptor, y el de la semana enciende o apaga todos sus temas. Tocar el botón de
            estudiar (<Play className="inline size-3.5 align-[-0.125em]" aria-hidden="true" />) en
            algo desactivado lo activa y lo abre para estudiar (y puedes deshacerlo al volver). Cada
            fila dice cuántas tarjetas te quedan por ver y sus repasos de hoy.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Las tarjetas nuevas por día son de todo el certamen</dt>
          <dd className="text-muted">
            «Tarjetas nuevas por día» es un solo número para todo el certamen, no uno por tema o
            clase. Si pones 20, salen 20 nuevas al día en total, de lo que tengas activado y en
            orden. Si estudias un tema solo, sus nuevas también cuentan dentro de esas 20. Por eso
            las nuevas de hoy aparecen una sola vez, junto a «Estudiar», y cada tema muestra solo
            sus repasos.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">La fecha de la prueba</dt>
          <dd className="text-muted">
            En las opciones del certamen puedes poner la fecha de tu prueba. Con ella, el sitio
            calcula cuántas tarjetas nuevas te tocan cada día para que alcances a ver todo lo
            activado, y deja los últimos días solo para repasar lo que ya viste: 1 día (Fácil), 3
            (Medio) o 7 (Intensivo), como elijas.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">«Saltar por hoy» y «No mostrar más»</dt>
          <dd className="text-muted">
            Reemplazan a enterrar y suspender: con la primera, la tarjeta vuelve mañana; con la
            segunda, no vuelve a salir. Las dos valen solo para esa tarjeta: las demás de la misma
            nota siguen saliendo (los otros huecos de un cloze, las otras máscaras de una imagen).
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Deshacer</dt>
          <dd className="text-muted">
            «Deshacer» anula lo último que hiciste en esa sesión de estudio. Si después estudiaste
            en otra pestaña o en otro dispositivo, no se deshace nada y el sitio te avisa: lo que
            hiciste sigue guardado.
          </dd>
        </div>
        <div>
          <dt className="font-semibold">«Reportar error»</dt>
          <dd className="text-muted">
            Está en cada tarjeta, pregunta y apunte. El reporte se revisa y, si hay un error, la
            pieza se corrige y sube de versión. Lo que reportaste está en{' '}
            <Link to={paths.myReports} className={link}>
              Mis reportes
            </Link>
            .
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Modo avanzado</dt>
          <dd className="text-muted">
            Para quien viene de Anki: se enciende en Opciones → Anki general. Las páginas de los
            mazos no cambian; se agregan una configuración para cada mazo, las banderas y la tabla
            de tarjetas con la búsqueda de Anki.
          </dd>
        </div>
      </dl>
    </section>
  );
}

function TroubleSection() {
  return (
    <section className="mt-12" aria-labelledby="trouble">
      <h2 id="trouble" className="font-serif text-xl font-semibold">
        Si algo falla
      </h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 leading-relaxed text-muted">
        <li>
          Vuelve a cargar la página: arregla casi todo. Lo que respondiste ya está guardado; si algo
          se está guardando todavía, el navegador te pregunta antes de salir.
        </li>
        <li>
          Si se corta la conexión mientras estudias, puedes seguir: arriba dice «Sin conexión» y
          cuánto falta por guardar, y se guarda solo cuando vuelve. No cierres la pestaña hasta
          entonces.
        </li>
        <li>
          Si dice que una tarjeta cambió en otra pestaña o dispositivo, o que no se pudo guardar tu
          avance, revisa tu conexión y vuelve a cargar: sigues desde lo último que quedó guardado.
        </li>
        <li>
          Si el error está en el material (una tarjeta, una pregunta, un apunte), usa «Reportar
          error».
        </li>
        <li>
          Si sigue fallando o no puedes entrar, escribe a <ContactLink /> contando qué pasó, en qué
          página y desde qué dispositivo y navegador.
        </li>
      </ul>
    </section>
  );
}
