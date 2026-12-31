// The texts of ShortcutsPopover.
import { keys } from '../../../../shared/ui/keys';

export type ShortcutItem = readonly [key: string, description: string];

export const shortcutsPopoverStrings = {
  buttonLabel: 'Atajos de teclado',
  buttonTitle: 'Atajos de teclado (?)',
  title: 'Atajos de teclado',
  showAnswer: ['Espacio / Enter', 'Mostrar respuesta'] as ShortcutItem,
  again: ['1', 'Otra vez'] as ShortcutItem,
  hard: ['2', 'Difícil'] as ShortcutItem,
  goodFour: ['3 / Espacio', 'Bien'] as ShortcutItem,
  easy: ['4', 'Fácil'] as ShortcutItem,
  goodTwo: ['2 / Espacio', 'Bien'] as ShortcutItem,
  undo: () => [keys('Ctrl+Z'), 'Deshacer'] as ShortcutItem,
  redo: () => [keys('Ctrl+Y'), 'Rehacer'] as ShortcutItem,
  buryCardSimple: ['-', 'Saltar por hoy'] as ShortcutItem,
  buryCardFull: ['-', 'Enterrar tarjeta'] as ShortcutItem,
  buryNote: ['=', 'Enterrar nota'] as ShortcutItem,
  suspendCardSimple: ['@', 'No mostrar más'] as ShortcutItem,
  suspendCardFull: ['@', 'Suspender tarjeta'] as ShortcutItem,
  suspendNote: ['!', 'Suspender nota'] as ShortcutItem,
  flags: () => [keys('Ctrl+1–7'), 'Bandera de color'] as ShortcutItem,
  fullscreen: ['F', 'Pantalla completa'] as ShortcutItem,
  help: ['?', 'Mostrar u ocultar atajos'] as ShortcutItem,
} as const;
