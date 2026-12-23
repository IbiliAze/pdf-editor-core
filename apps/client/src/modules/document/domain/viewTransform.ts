//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Page } from './page';
import { totalRotation } from './page';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Display <-> PDF user space conversion.
 *
 * The matrix is built exactly the way pdf.js builds a PageViewport transform,
 * so coordinates captured over a rendered page convert back to the same PDF
 * points. Blank pages get the same treatment with a synthetic view box.
 */
export type Matrix = [number, number, number, number, number, number];

export type ViewBox = [number, number, number, number];

export function viewTransform(viewBox: ViewBox, rotation: number, scale = 1): Matrix {
  const rot = ((rotation % 360) + 360) % 360;
  let a = 1;
  let b = 0;
  let c = 0;
  let d = -1;
  if (rot === 180) {
    a = -1;
    b = 0;
    c = 0;
    d = 1;
  } else if (rot === 90) {
    a = 0;
    b = 1;
    c = 1;
    d = 0;
  } else if (rot === 270) {
    a = 0;
    b = -1;
    c = -1;
    d = 0;
  }

  const centerX = (viewBox[0] + viewBox[2]) / 2;
  const centerY = (viewBox[1] + viewBox[3]) / 2;
  let offsetX: number;
  let offsetY: number;
  if (a === 0) {
    offsetX = Math.abs(centerY - viewBox[1]) * scale;
    offsetY = Math.abs(centerX - viewBox[0]) * scale;
  } else {
    offsetX = Math.abs(centerX - viewBox[0]) * scale;
    offsetY = Math.abs(centerY - viewBox[1]) * scale;
  }

  return [a * scale, b * scale, c * scale, d * scale, offsetX - a * scale * centerX - c * scale * centerY, offsetY - b * scale * centerX - d * scale * centerY];
}

/** What `m2` does and then `m1`, as pdf.js multiplies them. */
export const multiply = (m1: Matrix, m2: Matrix): Matrix => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

export function invert(m: Matrix): Matrix {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return [1, 0, 0, 1, 0, 0];
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

export const applyMatrix = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Convert a display-space rect to an axis-aligned PDF-space rect. */
export function rectToPdfWith(inv: Matrix, x: number, y: number, w: number, h: number): { x: number; y: number; width: number; height: number } {
  const [ax, ay] = applyMatrix(inv, x, y);
  const [bx, by] = applyMatrix(inv, x + w, y + h);
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    width: Math.abs(ax - bx),
    height: Math.abs(ay - by),
  };
}

export interface PageBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const cornersOf = ({ x, y, width, height }: PageBox): ViewBox => [
  Math.min(x, x + width),
  Math.min(y, y + height),
  Math.max(x, x + width),
  Math.max(y, y + height),
];

/**
 * The part of a page that a reader shows: its crop box, as far as that lies on the page. pdf.js measures the page on
 * screen by the same rule, so what was placed by eye goes to the same place in the file.
 */
export function visibleBox(media: PageBox, crop: PageBox): ViewBox {
  const m = cornersOf(media);
  const c = cornersOf(crop);
  const both: ViewBox = [Math.max(m[0], c[0]), Math.max(m[1], c[1]), Math.min(m[2], c[2]), Math.min(m[3], c[3])];
  return both[2] - both[0] > 0 && both[3] - both[1] > 0 ? both : m;
}

/** A page's size before any turning. */
export function unrotatedSize(page: Page): { width: number; height: number } {
  const rot = totalRotation(page);
  return rot === 90 || rot === 270 ? { width: page.height, height: page.width } : { width: page.width, height: page.height };
}

/**
 * Where the drawing of an annotation goes on its page: its box, turned as the drawing says of itself, fills the rectangle
 * of the annotation. Null when there is nothing of it to be seen.
 */
export const fitAppearance = (box: readonly number[], [a, b, c, d, e, f]: Matrix, rect: readonly number[]): Matrix | null => {
  const [bx1, by1, bx2, by2] = box;
  const [x1, y1, x2, y2] = rect;
  const corners = [
    [bx1, by1],
    [bx2, by1],
    [bx1, by2],
    [bx2, by2],
  ].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const [left, foot] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - foot];
  const sx = Math.abs(x2 - x1) / width;
  const sy = Math.abs(y2 - y1) / height;
  if (!(sx > 0 && sy > 0 && Number.isFinite(sx * sy))) return null;
  return [sx, 0, 0, sy, Math.min(x1, x2) - left * sx, Math.min(y1, y2) - foot * sy];
};
