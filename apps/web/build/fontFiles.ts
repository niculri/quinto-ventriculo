// Which assets the build may put inside the CSS or the code: any small one but a font, because a `data:` font does not pass
// the site's Content-Security-Policy.

const FONT = /\.(?:woff2?|ttf)$/;

/** For Vite's `assetsInlineLimit`: `undefined` leaves the decision to its size. */
export const fontsStayFiles = (file: string) => (FONT.test(file) ? false : undefined);
