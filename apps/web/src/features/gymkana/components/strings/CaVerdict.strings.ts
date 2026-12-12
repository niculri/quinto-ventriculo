// The texts of CaVerdict.

/** «Faltó decir qué es: arteria, vena o nervio.» */
function missingKind(kinds: readonly string[]): string {
  const rest = kinds.slice(0, -1).join(', ');
  const last = kinds.slice(-1).join('');
  return `Faltó decir qué es: ${rest ? `${rest} o ${last}` : last}.`;
}

export const caVerdictStrings = {
  right: 'Buena',
  rightTypo: 'Buena, revisa la ortografía',
  wrong: 'Mala',
  timedOut: 'Se acabó el tiempo',
  mine: ' (la corregiste tú)',
  wrote: 'Escribiste: ',
  nothing: 'sin respuesta',
  answerIs: 'Es: ',
  missingKind,
  countWrong: 'Contarla como mala',
  countRight: 'Contarla como buena',
} as const;
