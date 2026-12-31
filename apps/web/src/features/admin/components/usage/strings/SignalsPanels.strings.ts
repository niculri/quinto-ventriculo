// The texts of SignalsPanels (B12 clicks, funnels and friction in Admin → Usage).
import type { FrictionKind, FunnelStep, TrackedClick } from '@qv/schema';

export const signalsPanelsStrings = {
  clicks: {
    title: 'Botones más usados',
    hint: 'Últimos 30 días, sin identificar a nadie.',
    list: 'Botones más usados',
    empty: 'Todavía no hay clics registrados.',
  },
  funnels: {
    title: 'Embudos de estudio y tests',
    hint: 'Últimos 30 días: cuántos llegan a cada paso.',
    list: 'Embudos de estudio y tests',
    empty: 'Todavía no hay recorridos registrados.',
    ofFirst: (share: string) => `${share} del inicio`,
  },
  friction: {
    title: 'Dónde se quedan pegados',
    hint: 'Últimos 30 días: clics repetidos, búsquedas vacías, 404 y cargas lentas (> 3 s).',
    list: 'Puntos de fricción',
    empty: 'Sin puntos de fricción registrados.',
  },
  clickLabels: {
    'study.start': 'Estudiar mazo',
    'study.final_review': 'Repaso final',
    'study.fullscreen': 'Pantalla completa (Anki)',
    'study.shortcuts': 'Ver atajos (Anki)',
    'quiz.start': 'Comenzar test',
    'quiz.fullscreen': 'Pantalla completa (test)',
    'quiz.repeat_wrong': 'Repetir preguntas malas',
    'note.fullscreen': 'Pantalla completa (apunte)',
    'note.practice': 'Ponte a prueba (apunte)',
    'search.atlas': 'Puente a Atlas anatomía',
    'gymkana.write': 'Gymkana modo escribir',
  } satisfies Record<TrackedClick, string>,
  funnelLabels: {
    'study.open': 'Anki · Abrir sesión',
    'study.answer': 'Anki · Primera respuesta',
    'study.done': 'Anki · Terminar sesión',
    'quiz.open': 'Test · Abrir portada',
    'quiz.start': 'Test · Comenzar ronda',
    'quiz.answer': 'Test · Primera respuesta',
    'quiz.done': 'Test · Terminar ronda',
  } satisfies Record<FunnelStep, string>,
  frictionLabels: {
    rage_click: 'Clics repetidos sin efecto',
    empty_search: 'Búsqueda sin resultados',
    not_found: 'Página no encontrada (404)',
    slow_load: 'Carga lenta (> 3 s)',
  } satisfies Record<FrictionKind, string>,
} as const;
