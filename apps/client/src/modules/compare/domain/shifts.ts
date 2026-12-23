////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point, Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** How far something stands from where it stood. */
export interface Shift {
  dx: number;
  dy: number;
}

interface Moved extends Shift {
  middle: Point;
}

const middleOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 });

/** Two shifts this near are the same to the eye. In points. */
export const SAME_PLACE = 1.6;
export const isSameShift = (a: Shift, b: Shift, within = SAME_PLACE): boolean => Math.abs(a.dx - b.dx) <= within && Math.abs(a.dy - b.dy) <= within;
export const shiftOf = (from: Rect, to: Rect): Shift => ({ dx: to.x - from.x, dy: to.y - from.y });

/** So many of the nearest words say how what is beside them has moved. */
const NEAREST = 4;
/** Text is read in rows, so what is above is further away than what is beside. */
const DOWN = 2;

/**
 * How the words of a page have moved, to tell from them how anything near them has. When a row is put in, what follows it
 * stands lower with all that belongs to it, and nothing of that is a change.
 */
export class Shifts {
  constructor(private readonly words: readonly Moved[]) {}

  static between(pairs: readonly (readonly [Rect, Rect])[]): Shifts {
    return new Shifts(pairs.map(([from, to]) => ({ middle: middleOf(from), ...shiftOf(from, to) })));
  }

  /** The other way round: for what stands on the other page. */
  reversed(): Shifts {
    return new Shifts(this.words.map(({ middle, dx, dy }) => ({ middle: { x: middle.x + dx, y: middle.y + dy }, dx: 0 - dx, dy: 0 - dy })));
  }

  /** How the words nearest to it have moved, each way once and the nearest first. */
  near(rect: Rect): Shift[] {
    const { x, y } = middleOf(rect);
    const nearest: { far: number; word: Moved }[] = [];
    for (const word of this.words) {
      const far = Math.abs(word.middle.x - x) + DOWN * Math.abs(word.middle.y - y);
      if (nearest.length === NEAREST && far >= nearest[NEAREST - 1].far) continue;
      const at = nearest.findIndex(other => far < other.far);
      nearest.splice(at < 0 ? nearest.length : at, 0, { far, word });
      nearest.length = Math.min(nearest.length, NEAREST);
    }
    const found: Shift[] = [];
    for (const { word } of nearest) if (!found.some(other => isSameShift(other, word, 0.4))) found.push({ dx: word.dx, dy: word.dy });
    return found;
  }
}
