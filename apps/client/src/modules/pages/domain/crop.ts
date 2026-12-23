////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { clamp, MM, windowOf, wholeOf, type Page, type Point, type Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** How much is cut off each side of a page, in its display units. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** What a frame is taken hold of by: a side, a corner, or all of it. */
export type Grip = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'move';

/** The least that is left of a page in either direction, about 3.5 mm. There is no use in less, and it could not be taken hold of. */
export const SMALLEST_CROP = 10;
/** Cutting off less than this is an unsteady hand, or a number that was rounded. */
const NOTHING = 0.5;

const between = (from: number, to: number): [start: number, size: number] => [Math.min(from, to), Math.abs(to - from)];

/** How large something on a page is on paper. */
export const sizeInWords = ({ w, h }: Pick<Rect, 'w' | 'h'>): string => `${Math.round(w / MM)} × ${Math.round(h / MM)} mm`;

/** The frame between two corners, as far as it lies on the page. */
export const frameBetween = (a: Point, b: Point, { width, height }: Page): Rect => {
  const [x, w] = between(clamp(a.x, 0, width), clamp(b.x, 0, width));
  const [y, h] = between(clamp(a.y, 0, height), clamp(b.y, 0, height));
  return { x, y, w, h };
};

/** The frame, or one around the same place that is not too small to be taken hold of. */
export const largeEnough = ({ x, y, w, h }: Rect, { width, height }: Page): Rect => {
  const [across, down] = [Math.max(w, SMALLEST_CROP), Math.max(h, SMALLEST_CROP)];
  return { x: Math.min(x, width - across), y: Math.min(y, height - down), w: across, h: down };
};

/** One direction of a frame after its start, its end or both were moved. */
const moved = (start: number, size: number, by: number, held: 'start' | 'end' | 'both' | 'neither', room: number): [start: number, size: number] => {
  const end = start + size;
  if (held === 'both') return [clamp(start + by, 0, room - size), size];
  if (held === 'start') {
    const to = clamp(start + by, 0, end - SMALLEST_CROP);
    return [to, end - to];
  }
  if (held === 'end') return [start, clamp(end + by, start + SMALLEST_CROP, room) - start];
  return [start, size];
};

/** A frame after one of its sides or corners, or all of it, was dragged so far. */
export const reframed = (from: Rect, grip: Grip, by: Point, { width, height }: Page): Rect => {
  const held = (start: string, end: string) => (grip === 'move' ? 'both' : grip.includes(start) ? 'start' : grip.includes(end) ? 'end' : 'neither');
  const [x, w] = moved(from.x, from.w, by.x, held('w', 'e'), width);
  const [y, h] = moved(from.y, from.h, by.y, held('n', 's'), height);
  return { x, y, w, h };
};

export const marginsOf = ({ width, height }: Page, { x, y, w, h }: Rect): Margins => ({ top: y, right: width - x - w, bottom: height - y - h, left: x });

/** The page with so much cut off, whole again when that is nothing, or null when nothing would be left of it. */
export const croppedBy = (page: Page, { top, right, bottom, left }: Margins): Page | null => {
  const { w, h } = wholeOf(page);
  const crop: Rect = { x: left, y: top, w: w - left - right, h: h - top - bottom };
  if (crop.w < SMALLEST_CROP || crop.h < SMALLEST_CROP) return null;
  const { crop: _before, ...whole } = page;
  return Math.max(top, right, bottom, left) < NOTHING ? whole : { ...whole, crop };
};

const isSame = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Cuts the same off each side of all of these pages. One that would have nothing left, or that shows just this already, stays as it was. */
export const cropPages = (pages: readonly Page[], ids: readonly string[], margins: Margins): { pages: Page[]; tooSmall: string[] } => {
  const tooSmall: string[] = [];
  const next = pages.map(page => {
    if (!ids.includes(page.id)) return page;
    const cropped = croppedBy(page, margins);
    if (!cropped) tooSmall.push(page.id);
    return cropped && !isSame(windowOf(cropped), windowOf(page)) ? cropped : page;
  });
  return { pages: next, tooSmall };
};
