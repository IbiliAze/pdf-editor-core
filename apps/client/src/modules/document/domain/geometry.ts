//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rotation } from './page';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const DEG = Math.PI / 180;

/** Normalize a rectangle so width/height are positive. */
export function normRect<T extends Rect>(r: T): T {
  let { x, y, w, h } = r;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  return { ...r, x, y, w, h };
}

export const rectsOverlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function unionRect(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Map a point from a page's display space into the display space it will have
 * after rotating the page by `delta` degrees clockwise. `w`/`h` are the page
 * size *before* the rotation.
 */
export function rotatePointForPage(p: Point, delta: number, w: number, h: number): Point {
  const d = ((delta % 360) + 360) % 360;
  if (d === 90) return { x: h - p.y, y: p.x };
  if (d === 180) return { x: w - p.x, y: h - p.y };
  if (d === 270) return { x: p.y, y: w - p.x };
  return { ...p };
}

/** The same for a box. */
export function rotateRectForPage({ x, y, w, h }: Rect, delta: number, width: number, height: number): Rect {
  const a = rotatePointForPage({ x, y }, delta, width, height);
  const b = rotatePointForPage({ x: x + w, y: y + h }, delta, width, height);
  return normRect({ ...a, w: b.x - a.x, h: b.y - a.y });
}

export const addRotation = (r: Rotation, delta: number): Rotation => ((((r + delta) % 360) + 360) % 360) as Rotation;
