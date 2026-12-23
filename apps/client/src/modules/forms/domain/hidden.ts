////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { boxRound, cornersOf, isCovered, rectsOverlap, type Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** What lies over a page: what is removed from it, and what only covers it. */
export interface Over {
  removed: readonly Rect[];
  covers: readonly (Rect & { angle?: number })[];
}

export const NOTHING_OVER: Over = { removed: [], covers: [] };

/**
 * How far a cover may reach over words that are still seen, as shares of their height: what was made to cover the words
 * beside them, or over them, comes that near. Nothing may be left of what is removed, so that has no such room.
 */
const TOUCHED = { across: 0.1, down: 0.25 };

/** Whether any of a box that matters lies under something. It is turned by `angle`, and `height` is that of the words in it. */
export const isHidden = (
  at: Rect,
  { removed, covers }: Over,
  { height, angle }: { height: number; angle: number } = { height: Math.min(at.w, at.h), angle: 0 },
): boolean => {
  const corners = cornersOf(at, angle);
  if (removed.some(area => rectsOverlap(area, boxRound(corners)))) return true;
  // What is less wide or high than the room for a touch is hidden once half of it is.
  return isCovered(corners, covers, ({ w, h }) => ({ across: Math.min(TOUCHED.across * height, w / 2), down: Math.min(TOUCHED.down * height, h / 2) }));
};
