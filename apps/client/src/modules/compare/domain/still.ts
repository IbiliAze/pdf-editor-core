////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { unionRect, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { bodyOf } from './edges';
import { countBefore, inOrder, range, runsOf, shiftsOf, type Hunk, type Work } from './found';
import type { PagePair } from './pairing';
import { isSameShift, shiftOf } from './shifts';
import type { PageRead } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** After so many words whoever asked for it may rest. */
const STEPS = 100;

const isOver = (one: Rect, other: Rect): boolean => one.x < other.x + other.w && other.x < one.x + one.w;

/**
 * Tells whether text has passed what stands where it stood. Then two paragraphs have changed places, and one of them has
 * come to stand exactly where it was. The text beside it is in another column, and passes nothing.
 */
class Passing {
  private readonly rows = { a: new Map<number, number>(), b: new Map<number, number>() };
  private readonly bodies: { a: (readonly [number, number])[]; b: (readonly [number, number])[] };
  private readonly reaches = { a: new Map<number, Rect>(), b: new Map<number, Rect>() };
  /** The words that both have, in the order that they have in both. */
  private readonly kept: [number, number][];

  constructor(
    private readonly found: Work,
    pairs: readonly PagePair[],
    pagesOfA: readonly PageRead[],
    pagesOfB: readonly PageRead[],
  ) {
    for (const [row, pair] of pairs.entries()) {
      if (pair.a !== null) this.rows.a.set(pair.a, row);
      if (pair.b !== null) this.rows.b.set(pair.b, row);
    }
    this.bodies = { a: pagesOfA.map(bodyOf), b: pagesOfB.map(bodyOf) };
    this.kept = inOrder(found).filter(([i]) => i < found.a.edge);
  }

  /** Whether one word is before the other or after it, from above. */
  private order(side: 'a' | 'b', one: number, other: number): number {
    const { words, pages } = this.found[side];
    const [row, place] = [this.rows[side].get(pages[one]) as number, this.rows[side].get(pages[other]) as number];
    if (row !== place) return row - place;
    const [{ y, h }, box] = [words[one].boxes[0], words[other].boxes[0]];
    return Math.abs(y - box.y) < 0.5 * Math.min(h, box.h) ? 0 : y - box.y;
  }

  private isAtEdge(side: 'a' | 'b', place: number): boolean {
    if (place >= this.found[side].edge) return true;
    const [from, to] = this.bodies[side][this.found[side].pages[place]];
    const { y } = this.found[side].words[place].boxes[0];
    return y < from || y >= to;
  }

  /** From where to where the row goes that a word is in, or its cell. */
  private reachOf(side: 'a' | 'b', place: number): Rect {
    const known = this.reaches[side].get(place);
    if (known) return known;
    const { words, pages } = this.found[side];
    const isBeside = (i: number): boolean => words[i]?.cell === words[place].cell && words[i].row === words[place].row && pages[i] === pages[place];
    let [from, to] = [place, place];
    while (isBeside(from - 1)) from -= 1;
    while (isBeside(to + 1)) to += 1;
    const reach = unionRect(range(from, to + 1).map(i => words[i].boxes[0])) as Rect;
    for (let i = from; i <= to; i += 1) this.reaches[side].set(i, reach);
    return reach;
  }

  isPassed(i: number, j: number): boolean {
    // Text goes from page to page over what is at the head and the foot of each.
    if (this.isAtEdge('a', i) && this.isAtEdge('b', j)) return false;
    const [one, other] = [countBefore(this.kept, 0, i), countBefore(this.kept, 1, j)];
    for (const [k, m] of this.kept.slice(Math.min(one, other), Math.max(one, other)))
      if (
        this.order('a', k, i) * this.order('b', m, j) < 0 &&
        isOver(this.reachOf('a', k), this.reachOf('a', i)) &&
        isOver(this.reachOf('b', m), this.reachOf('b', j)) &&
        !this.isAtEdge('a', k) &&
        !this.isAtEdge('b', m)
      )
        return true;
    return false;
  }
}

/**
 * Finds what stands where it stood. The foot of a page is read between two pages, and a table now by its rows and now
 * by its columns: that a word comes earlier or later in such an order is nothing that somebody sees.
 */
export function* findStill(
  found: Work,
  hunks: readonly Hunk[],
  pairs: readonly PagePair[],
  pagesOfA: readonly PageRead[],
  pagesOfB: readonly PageRead[],
): Generator<void, void> {
  yield;
  const { a, b, names, ofA, ofB } = found;
  const others = new Map(pairs.flatMap(pair => (pair.a === null || pair.b === null ? [] : [[pair.a, pair.b] as const])));
  const shifts = shiftsOf(found, pairs);
  yield;
  const left = new Map<string, number[]>();
  for (const j of hunks.flatMap(hunk => hunk.b)) {
    const name = `${b.pages[j]} ${names.b[j]}`;
    left.set(name, [...(left.get(name) ?? []), j]);
  }
  const still = new Map<number, number>();
  const taken = new Map<number, number>();
  for (const [n, i] of hunks.flatMap(hunk => hunk.a).entries()) {
    if (n % STEPS === STEPS - 1) yield;
    const { boxes } = a.words[i];
    const candidates = left.get(`${others.get(a.pages[i])} ${names.a[i]}`);
    if (!candidates) continue;
    const near = [{ dx: 0, dy: 0 }, ...(shifts.get(a.pages[i])?.near(boxes[0]) ?? [])];
    const j = candidates.find(place => !taken.has(place) && near.some(shift => isSameShift(shift, shiftOf(boxes[0], b.words[place].boxes[0]))));
    if (j === undefined) continue;
    still.set(i, j);
    taken.set(j, i);
  }
  if (!still.size) return;

  const passing = new Passing(found, pairs, pagesOfA, pagesOfB);
  yield;
  function* isStill(run: readonly number[]): Generator<void, boolean> {
    for (const i of run) {
      if (passing.isPassed(i, still.get(i) as number)) return false;
      yield;
    }
    return true;
  }
  for (const run of runsOf([...still.keys()].sort((x, y) => x - y))) {
    if (yield* isStill(run)) continue;
    for (const i of run) {
      taken.delete(still.get(i) as number);
      still.delete(i);
    }
  }
  /** One word of many may stand where the same word stood by chance, as "the" does. */
  const meantOf = (own: readonly number[], known: ReadonlyMap<number, number>): number[] => {
    const both = own.filter(place => known.has(place));
    return 2 * both.length >= own.length ? both : runsOf(both).flatMap(run => (run.length > 1 ? run : []));
  };
  const meantInB = new Set(hunks.flatMap(hunk => meantOf(hunk.b, taken)));
  for (const i of hunks.flatMap(hunk => meantOf(hunk.a, still))) {
    const j = still.get(i) as number;
    if (meantInB.has(j)) [ofA[i], ofB[j]] = [j, i];
  }
}
