// A group's name as text, for the name of its switch.
export const plainText = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent;
