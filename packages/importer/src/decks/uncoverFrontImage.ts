// The back of a card whose image goes in front: what the template's script does in Anki, done here, where the site
// drops scripts and the image names are still known (after this they are only content keys).

/** The script of the author's basic and cloze note types that uncovers the image in front. */
const SCRIPT_MARK = "querySelector('.extras .imagen-panel')";

const QUESTION = /<div class="(?:pregunta|texto-cloze)">/;
const QUESTION_END = /<hr id="answer"|<div class="extras"/;
const FRONT_IMAGE = /<div class="imagen">(?:(?!<\/div>)[\s\S])*?<img\b[^>]*?\bsrc="([^"]*)"/;
const PANEL = /<div class="[^"]*\bimagen-panel\b[^"]*"[^>]*>((?:(?!<\/?div\b)[\s\S])*)<\/div>/;
const IMAGE_SRC = /<img\b[^>]*?\bsrc="([^"]*)"/g;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  '#x27': "'",
};

/** The file name without folder nor extension, as the script reads it from `getAttribute('src')`. */
function baseName(attribute: string): string {
  const src = attribute.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e: string) => ENTITIES[e]!);
  return decodeURIComponent(src.split('/').pop()!).replace(/\.[^.]+$/, '');
}

/**
 * The same figure: the same file, or one named «<figure>_tapada(s)/_tapado(s)/_sin_…» whose start (two parts or more
 * between «_») is the other's, unless the first part that differs is, in both, a figure number.
 */
function sameFigure(front: string, below: string): boolean {
  if (front === below) return true;
  const covered = /_(tapad[ao]s?|sin_[a-z]+)$/.exec(front);
  if (!covered) return false;
  const x = front.slice(0, covered.index).split('_');
  const y = below.split('_');
  let k = 0;
  while (k < x.length && k < y.length && x[k] === y[k]) k++;
  if (k < 2) return false;
  return !(k < x.length && k < y.length && /\d/.test(x[k]!) && /\d/.test(y[k]!));
}

export function uncoverFrontImage(answer: string): string {
  if (!answer.includes(SCRIPT_MARK)) return answer;
  const start = QUESTION.exec(answer);
  if (!start) return answer;
  const end = QUESTION_END.exec(answer.slice(start.index));
  const question = answer.slice(start.index, end ? start.index + end.index : undefined);
  const front = FRONT_IMAGE.exec(question);
  const panel = PANEL.exec(answer);
  const images = panel ? [...panel[1]!.matchAll(IMAGE_SRC)] : [];
  if (!front || !panel || images.length !== 1) return answer;
  const below = images[0]![1]!;
  try {
    if (!sameFigure(baseName(front[1]!), baseName(below))) return answer;
  } catch {
    return answer;
  }
  const frontAt = start.index + front.index + front[0].length - front[1]!.length - 1;
  const uncovered = `${answer.slice(0, frontAt)}${below}${answer.slice(frontAt + front[1]!.length)}`;
  return uncovered.replace(PANEL, (whole) => whole.replace(/>/, ' hidden>'));
}
