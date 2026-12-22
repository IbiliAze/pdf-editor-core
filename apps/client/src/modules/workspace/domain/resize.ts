////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

const SMALLEST = 8;

/** A box after one of its handles was dragged. With `keepAspect` a corner keeps the box in proportion. */
export const resizedRect = (base: Rect, handle: string, dx: number, dy: number, keepAspect: boolean): Rect => {
  let w = base.w + (handle.includes('e') ? dx : handle.includes('w') ? -dx : 0);
  let h = base.h + (handle.includes('s') ? dy : handle.includes('n') ? -dy : 0);
  w = Math.max(SMALLEST, w);
  h = Math.max(handle === 'e' || handle === 'w' ? 0 : SMALLEST, h);
  if (keepAspect && base.h && handle.length === 2) h = w / (base.w / base.h);
  // The edge across from the handle stays where it is, also when the box can get no smaller.
  return { x: handle.includes('w') ? base.x + base.w - w : base.x, y: handle.includes('n') ? base.y + base.h - h : base.y, w, h };
};
