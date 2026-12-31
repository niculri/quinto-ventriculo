// SPDX-License-Identifier: AGPL-3.0-or-later
// Portions derived from Anki (https://github.com/ankitects/anki), © Ankitects Pty Ltd and contributors,
// AGPL-3.0-or-later. Modified for El Quinto Ventrículo in 2026.
// Spanish texts from Anki's translations (BSD-3-Clause and public domain, as Anki's LICENSE says).

// The texts of GeneralOptions.

export const generalOptionsStrings = {
  general: {
    intro: 'Valen para todos los mazos.',
    elsewhere: 'Lo de cada tipo de mazo está en',
    advancedMode: 'Modo avanzado',
    advancedModeHelp:
      'Agrega opciones sin cambiar las páginas: una configuración por mazo, banderas y la tabla de tarjetas con la búsqueda de Anki.',
    general: 'General',
    fourButtons: 'Mostrar los 4 botones',
    fourButtonsHelp: 'Agrega «Difícil» y «Fácil» a «Otra vez» y «Bien» al responder.',
    answerTimer: 'Mostrar el temporizador',
    answerTimerHelp: 'Cuenta los segundos de cada tarjeta hasta que muestras la respuesta.',
    dayStartsAt: 'Tu día de estudio termina a las',
    dayStartsAtHelp: (zone: string) =>
      `En tu hora local (${zone}). Lo que respondas antes de esa hora cuenta para el día anterior.`,
    hour: (h: string) => (h === '0' ? '0:00 (medianoche)' : `${h}:00`),
    advanced: 'Avanzado',
    learnAhead: 'Límite del estudio por adelantado',
    learnAheadHelp:
      'Si no quedan tarjetas listas ahora, adelanta las de aprendizaje que vencen dentro de estos minutos (por ejemplo, 20 min). En 0, espera a que venza cada paso.',
    minutes: 'min',
    parentLimits: 'Respetar los límites de los mazos de arriba',
    parentLimitsHelp:
      'Encendido: si estudias una clase, también cuenta el tope de tarjetas por día de su certamen y su ramo; si ya llegaste al del certamen, la clase no te da más. Apagado: al estudiar una clase, solo cuenta el tope de esa clase.',
    timeZone: (zone: string) => `Zona horaria: ${zone} (la de tu navegador).`,
  },
} as const;
