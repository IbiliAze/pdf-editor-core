////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rectsOverlap, type Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** The side of a square of the page, and in how many of them a box may lie before going through them is no gain. */
const SIDE = 100;
const MANY = 64;

const squaresOf = ({ x, y, w, h }: Rect): string[] | null => {
  const [left, right, top, bottom] = [x, x + w, y, y + h].map(edge => Math.floor(edge / SIDE));
  // A file may have type of any size, and at any place.
  if (!((right - left + 1) * (bottom - top + 1) <= MANY)) return null;
  const squares: string[] = [];
  for (let across = left; across <= right; across += 1) for (let down = top; down <= bottom; down += 1) squares.push(`${across} ${down}`);
  return squares;
};

/**
 * Boxes by where they lie, each with a number, to be asked which of them another box lies over. A page may say one thing
 * thousands of times, and to compare each with every other takes seconds in which nothing else can be done.
 */
export class BoxesOnPage {
  private readonly all: { rect: Rect; of: number }[] = [];
  private readonly large: { rect: Rect; of: number }[] = [];
  private readonly bySquare = new Map<string, { rect: Rect; of: number }[]>();

  add(rect: Rect, of: number): void {
    const box = { rect, of };
    this.all.push(box);
    const squares = squaresOf(rect);
    if (!squares) this.large.push(box);
    for (const square of squares ?? []) {
      const there = this.bySquare.get(square);
      if (there) there.push(box);
      else this.bySquare.set(square, [box]);
    }
  }

  /** The lowest number of those that this one lies over. */
  firstUnder(rect: Rect): number | undefined {
    const near = squaresOf(rect)?.flatMap(square => this.bySquare.get(square) ?? []);
    const under = (near ? [...near, ...this.large] : this.all).filter(box => rectsOverlap(box.rect, rect));
    return under.length ? under.reduce((first, { of }) => Math.min(first, of), Infinity) : undefined;
  }
}
