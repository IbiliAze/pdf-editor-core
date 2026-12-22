export const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6];

const FIRST = ZOOM_LEVELS[0];
const LAST = ZOOM_LEVELS[ZOOM_LEVELS.length - 1];

/** The next level up or down. The zoom can be between two of them, when the page was fitted to the window. */
export const nextZoom = (zoom: number, direction: 1 | -1): number =>
  direction === 1 ? (ZOOM_LEVELS.find(level => level > zoom + 0.01) ?? LAST) : (ZOOM_LEVELS.findLast(level => level < zoom - 0.01) ?? FIRST);

/** What a page opens at: whole on a small screen, and no larger than is comfortable on a large one. */
export const openingZoom = (pageWidth: number, available: number): number => Math.min(1.25, Math.max(0.4, available / pageWidth));
