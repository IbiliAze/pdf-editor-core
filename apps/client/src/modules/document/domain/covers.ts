//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Point, Rect } from './geometry';
import { framePoint, intoFrame } from './text';
////////////////////////////////////////////////////////////////////////////////////////??

/** Something that lies over a page, turned by `angle`. */
interface Cover extends Rect {
  angle?: number;
}

/** How far a cover may reach over a box that is still seen: what was made to cover the thing beside it comes that near. */
interface Room {
  across: number;
  down: number;
}

/** The corners of a box that `angle` turns into place. */
export const cornersOf = ({ x, y, w, h }: Rect, angle = 0): Point[] => [x, x + w].flatMap(u => [framePoint({ angle }, u, y), framePoint({ angle }, u, y + h)]);

/** The box round these corners, as it is seen from a frame that is turned by `angle`. */
export const boxRound = (corners: readonly Point[], angle = 0): Rect => {
  const seen = corners.map(corner => intoFrame(angle, corner));
  const [us, vs] = [seen.map(({ u }) => u), seen.map(({ v }) => v)];
  const [x, y] = [Math.min(...us), Math.min(...vs)];
  return { x, y, w: Math.max(...us) - x, h: Math.max(...vs) - y };
};

/** Two bands of one shape meet, but for what is lost in counting. */
const MEET = 0.01;

/**
 * Whether more than a touch of what has these corners lies under something. What is round tells what it covers in thin
 * bands, so those that meet are taken together. What only touches it from above and from below does not meet.
 *
 * `roomFor` is told the box as it is seen from the frame of the cover.
 */
export const isCovered = (corners: readonly Point[], covers: readonly Cover[], roomFor: (box: Rect) => Room): boolean => {
  const frames = new Map<number, Cover[]>();
  for (const cover of covers) {
    const { angle = 0 } = cover;
    const alike = frames.get(angle);
    if (alike) alike.push(cover);
    else frames.set(angle, [cover]);
  }
  return [...frames].some(([angle, alike]) => {
    const box = boxRound(corners, angle);
    const room = roomFor(box);
    const reaches = alike
      .filter(({ x, w }) => Math.min(x + w, box.x + box.w) - Math.max(x, box.x) >= room.across)
      .map(({ y, h }) => ({ from: Math.max(y, box.y), to: Math.min(y + h, box.y + box.h) }))
      .filter(({ from, to }) => to > from)
      .sort((a, b) => a.from - b.from);
    let [start, end] = [-Infinity, -Infinity];
    return reaches.some(({ from, to }) => {
      if (from > end + MEET) [start, end] = [from, to];
      else end = Math.max(end, to);
      return end - start > room.down;
    });
  });
};
