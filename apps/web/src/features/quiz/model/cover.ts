// HTML as one line of text (a group's name for its switch, a question in a list): a line break or the end of a block
// leaves a space, so «…?<br>1. Uno<br>2. Dos» does not read «…?1. Uno2. Dos».
const BLOCK_ENDS = /<(?:br|\/p|\/li|\/h\d|\/tr|\/td|\/th|\/figcaption)\b[^>]*>/gi;

export const plainText = (html: string) =>
  new DOMParser()
    .parseFromString(html.replace(BLOCK_ENDS, '$& '), 'text/html')
    .body.textContent.replace(/\s+/g, ' ')
    .trim();
