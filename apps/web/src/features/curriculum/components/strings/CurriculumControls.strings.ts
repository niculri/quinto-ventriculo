// Texts of CurriculumControls.
import { plural } from '../../../../shared/lib/plural';

export const curriculumControlsStrings = {
  progress: 'Mi avance',
  area: 'Área',
  allAreas: 'Todas las áreas',
  passed: 'Pasado',
  studying: 'Cursando',
  available: 'Lo puedes tomar',
  blocked: 'Aún no',
  summary: (passed: number, total: number, studying: number, available: number) =>
    `Llevas ${String(passed)} de ${String(total)} créditos · cursando ${plural(studying, 'ramo', 'ramos')} · ${plural(available, 'ramo', 'ramos')} que puedes tomar`,
  wide: 'Ver a lo ancho',
  leaveWide: 'Cerrar la vista a lo ancho',
  smaller: 'Achicar la malla',
  larger: 'Agrandar la malla',
  percent: (percent: number) => `${String(percent)} %`,
  hint: 'Toca un ramo para ver lo que necesitas antes y lo que abre; el cuadrito de cada ramo cambia tu avance.',
} as const;
