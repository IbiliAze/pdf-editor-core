////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ShapeKind } from './elements';
////////////////////////////////////////////////////////////////////////////////////////??

/** Whether it matters which end came first. */
export const isDirected = (shape: ShapeKind): boolean => shape === 'line' || shape === 'arrow';

const EIGHTH = Math.PI / 4;

/** Where a drag ends with Shift held: on a square, a circle, or a line at a multiple of 45 degrees. */
export const constrained = (from: Point, to: Point, shape: ShapeKind): Point => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (isDirected(shape)) {
    const angle = Math.round(Math.atan2(dy, dx) / EIGHTH) * EIGHTH;
    const length = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return { x: from.x + Math.sign(dx || 1) * side, y: from.y + Math.sign(dy || 1) * side };
};
