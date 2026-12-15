// The size of the curriculum in full screen: the steps of «Achicar» and «Agrandar», and the largest one that fits the
// window's height when it opens.

export const ZOOMS: readonly number[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1];

/** What full screen keeps over and around the map: the controls, the margins and the map's border. */
const RESERVED = 200;

export const fitZoom = (windowHeight: number, mapHeight: number): number =>
  ZOOMS.findLast((z) => mapHeight * z + RESERVED <= windowHeight) ?? ZOOMS[0]!;

/** One step smaller (-1) or larger (1), never past the ends; null when there is no step that way. */
export const stepZoom = (zoom: number, by: -1 | 1): number | null =>
  ZOOMS[ZOOMS.indexOf(zoom) + by] ?? null;
