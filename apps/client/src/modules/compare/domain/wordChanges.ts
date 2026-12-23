////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { unionRect, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isOnMany, type Change, type Part, type Place } from './change';
import { coveredIn, type Covered, type Region } from './covered';
import { isNearEdge, numberOf } from './edges';
import type { PagePair } from './pairing';
import { amid, isOneText, neighbour, quoted, rowName, whole, type Flow, type Told } from './quote';
import { NONE, runsOf, shiftsOf, type Hunk, type Move, type TextFound, type ToldFound } from './found';
import type { Shifts } from './shifts';
import { isCovered, isWordy, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is said of a change, before it has its name in the list. */
export type Unnamed = Omit<Change, 'id'>;
export type Side = 'a' | 'b';

/** What the words of two documents tell, and what the comparison of the pictures has to know of them. */
export interface WordsSaid {
  changes: Unnamed[];
  /** The same words again, for whatever else is said of them. What is hidden cannot be read in these. */
  found: ToldFound;
  /** The pages that only one of them has, by their pairs. The text of any other page without a pair has run on from its neighbour. */
  alone: Set<number>;
}

/** Of a page that was put in, no more than this many of its words are in the other document in the same place among the rest. */
const CHANCE = 0.1;
/** So far to the side is another column, in heights of the type, when what is above and below has not gone there. */
const COLUMN = 1.4;
/** So few words are quoted with what is beside them. */
const FEW = 3;
/** On so many pages in the same place it is one change: a heading that every page has. */
const EVERYWHERE = 3;
const AS_PLACED = 4;

const boxOf = (word: Word): Rect => unionRect(word.boxes) as Rect;

export const partOf = (flow: Told, places: readonly number[], text = quoted(flow, places)): Part | null => {
  if (!places.length) return null;
  const pages = new Map<number, Rect[]>();
  for (const place of places) {
    const page = flow.pages[place];
    pages.set(page, [...(pages.get(page) ?? []), ...flow.words[place].boxes]);
  }
  return { text, places: [...pages].map(([page, boxes]): Place => ({ page, boxes: inRows(boxes) })) };
};

/** Puts the boxes of words that stand side by side together, so that a row is marked once. */
export const inRows = (boxes: readonly Rect[]): Rect[] => {
  const rows: Rect[] = [];
  for (const box of boxes) {
    const last = rows.at(-1);
    const isBeside =
      last &&
      Math.abs(last.y + last.h / 2 - box.y - box.h / 2) < 0.4 * Math.min(last.h, box.h) &&
      box.x - (last.x + last.w) < 1.2 * box.h &&
      last.x - (box.x + box.w) < 1.2 * box.h;
    if (isBeside) rows[rows.length - 1] = unionRect([last, box]) as Rect;
    else rows.push({ x: box.x, y: box.y, w: box.w, h: box.h });
  }
  return rows;
};

/** Whether a word is no part of the text of its page: it is in its head or its foot, or has a row to itself. */
const isOffText = ({ words, pages, edge }: Flow, i: number): boolean =>
  i >= edge || [i - 1, i + 1].every(at => words[at]?.row !== words[i].row || pages[at] !== pages[i]);

const isShort = (places: readonly number[]): boolean => places.length > 0 && places.length <= FEW;
const FIGURE = /^[\p{Sc}+\-−(]*\p{N}/u;

/** Turns what differs into changes that can be said in a sentence. */
class Teller {
  readonly changes: Unnamed[] = [];
  private readonly rows: Record<Side, Map<number, number>> = { a: new Map(), b: new Map() };
  private readonly numbers: Hunk[] = [];
  private readonly found: ToldFound;

  constructor(
    private readonly covered: Covered,
    private readonly pairs: readonly PagePair[],
    private readonly pages: Record<Side, readonly PageRead[]>,
    private readonly alone: Set<number>,
  ) {
    ({ found: this.found } = covered);
    for (const [row, { a, b }] of pairs.entries()) {
      if (a !== null) this.rows.a.set(a, row);
      if (b !== null) this.rows.b.set(b, row);
    }
  }

  *tell(): Generator<void, WordsSaid> {
    this.tellPages();
    const { found, alone } = this;
    const { others } = this.covered;
    const shifts = shiftsOf(found, this.pairs);
    for (const region of this.covered.regions) this.tellRegion(region, shifts);
    yield;
    const isTold = { a: (i: number) => alone.has(this.rowOf('a', i)), b: (j: number) => alone.has(this.rowOf('b', j)) };
    for (const hunk of found.hunks) {
      const a = hunk.a.filter(i => !isCovered(found.a.words[i]) && !isTold.a(i));
      const b = hunk.b.filter(j => !others.has(j) && !isTold.b(j));
      // A mark that is left beside a redacted place goes with it, and so does what is hidden there for another reason.
      const isBeside =
        a.length < hunk.a.length ||
        b.length < hunk.b.length ||
        (
          [
            [found.a, a],
            [found.b, b],
          ] as const
        ).some(([{ words }, own]) => own.some(i => [words[i - 1], words[i + 1]].some(word => word && isCovered(word))));
      const isSeen = a.some(i => isWordy(found.a.words[i])) || b.some(j => isWordy(found.b.words[j]));
      if (isBeside && !isSeen && !this.isHiddenElsewhere(hunk, b)) continue;
      // All of what the other document has against these words may be what was redacted beside them.
      if (a.length && !b.length && hunk.b.some(j => others.has(j))) for (const run of runsOf(a)) this.tellBeside(run, hunk.b);
      else for (const part of this.byCells({ a, b })) this.tellHunk(part);
      yield;
    }
    for (const move of found.moves) this.tellMove(move);
    this.tellNumbers();
    // Words that both have, so there is nothing to say of them on a page that only one of the two has.
    for (const spaced of found.spaced) {
      const isHidden = spaced.a.some(i => isCovered(found.a.words[i])) || spaced.b.some(j => others.has(j));
      if (!isHidden && !spaced.a.some(isTold.a) && !spaced.b.some(isTold.b)) this.tellHunk(spaced);
    }
    yield;
    yield* this.tellShifted();
    return { changes: this.changes, found, alone };
  }

  /** Whether all of what was put in is hidden and is beside no redacted place: that there is something is told all the same. */
  private isHiddenElsewhere({ a, b }: Hunk, left: readonly number[]): boolean {
    const { others } = this.covered;
    const { words } = this.found.b;
    if (a.length || left.length < b.length || !left.some(j => isCovered(words[j]))) return false;
    return ![b[0] - 1, b[b.length - 1] + 1].some(j => others.has(j));
  }

  private rowOf(side: Side, place: number): number {
    return this.rows[side].get(this.found[side].pages[place]) as number;
  }

  /** A page that only one of the two has is one change, and its words are not told one by one. */
  private tellPages(): void {
    for (const [row, { a, b, moved }] of this.pairs.entries()) {
      const place = (page: number | null): Part | null => (page === null ? null : { text: '', places: [{ page, boxes: [] }] });
      if (moved) this.changes.push({ kind: 'page-moved', row, a: place(a), b: place(b) });
      if (this.alone.has(row)) this.changes.push({ kind: 'page', row, a: place(a), b: place(b) });
    }
  }

  /**
   * Every redacted place is told, once and always in the same way. If one were left out because the other document has
   * nothing there, or has the same, the list would say what is under it.
   */
  private tellRegion({ page, areas, own, others }: Region, shifts: ReadonlyMap<number, Shifts>): void {
    const row = this.rows.a.get(page) as number;
    const { b: beside } = this.pairs[row];
    const { dx, dy } = shifts.get(page)?.near(areas[0])[0] ?? { dx: 0, dy: 0 };
    const there = beside === null ? null : { text: '', places: [{ page: beside, boxes: areas.map(({ x, y, w, h }) => ({ x: x + dx, y: y + dy, w, h })) }] };
    const places = others.toSorted((i, j) => i - j);
    this.changes.push({
      kind: 'redacted',
      row,
      a: { text: '', places: [{ page, boxes: areas }] },
      b: partOf(this.found.b, places, '') ?? there,
      words: { a: own, b: places },
    });
  }

  private tellBeside(own: number[], others: number[]): void {
    const { a, b } = this.found;
    this.changes.push({ kind: 'redacted', row: this.rowOf('a', own[0]), a: partOf(a, own), b: partOf(b, others, ''), words: { a: own, b: others } });
  }

  /** A hidden word at the end of what was moved is left out: whether it went along is not said. */
  private tellMove({ a, b }: Move): void {
    const { a: own, b: other } = this.found;
    const isSeen = (i: number): boolean => isWordy(own.words[i]);
    const [first, last] = [a.findIndex(isSeen), a.findLastIndex(isSeen)];
    if (first < 0) return;
    const isHidden = (i: number): boolean => isCovered(own.words[i]);
    let [from, to] = [first, last];
    while (from > 0 && !isHidden(a[from - 1])) from -= 1;
    while (to + 1 < a.length && !isHidden(a[to + 1])) to += 1;
    const places = a.slice(from, to + 1);
    const { ofA } = this.found;
    const [start, end] = [places.find(i => ofA[i] >= 0), places.findLast(i => ofA[i] >= 0)];
    // When the words that can be seen were all changed, they have no others to go by.
    const others = b.filter(j => (start === undefined || end === undefined ? !isCovered(other.words[j]) : j >= ofA[start] && j <= ofA[end]));
    if (!others.length) return;
    const row = this.rowOf('a', places[0]);
    const isElsewhere = row !== this.rowOf('b', others[0]);
    this.changes.push({ kind: 'moved', row, a: partOf(own, places), b: partOf(other, others), ...(isElsewhere && { isElsewhere }) });
  }

  /** Cuts a change that goes over several cells of a table, when both have as many of them. */
  private byCells(hunk: Hunk): Hunk[] {
    const cut = (flow: Flow, places: readonly number[]): number[][] => {
      const parts: number[][] = [];
      for (const place of places) {
        const last = parts.at(-1)?.at(-1);
        if (last === undefined || !isOneText(flow, last, place)) parts.push([place]);
        else parts[parts.length - 1].push(place);
      }
      return parts;
    };
    const { a: own, b: other } = this.found;
    const [a, b] = [cut(own, hunk.a), cut(other, hunk.b)];
    if (a.length && a.length === b.length) return a.map((part, n) => ({ a: part, b: b[n] }));
    if (a.length && b.length) return [hunk];
    return [...this.byRows(own, a).map(part => ({ a: part, b: [] })), ...this.byRows(other, b).map(part => ({ a: [], b: part }))];
  }

  /** Puts the cells of a row together again when all of them are there: it is the row that was put in. */
  private byRows(flow: Flow, parts: readonly number[][]): number[][] {
    const isBeside = (i: number, j: number): boolean => flow.words[j]?.row === flow.words[i].row && flow.pages[j] === flow.pages[i];
    const rows: number[][] = [];
    for (let n = 0; n < parts.length; n += 1) {
      const [first] = parts[n];
      let last = n;
      while (parts[last + 1] && isBeside(first, parts[last + 1][0])) last += 1;
      const row = parts.slice(n, last + 1).flat();
      const isWhole = !isBeside(first, first - 1) && !isBeside(first, row[row.length - 1] + 1) && row[row.length - 1] - first === row.length - 1;
      if (isWhole && last > n) {
        rows.push(row);
        n = last;
      } else rows.push([...parts[n]]);
    }
    return rows;
  }

  private tellHunk(hunk: Hunk): void {
    const { a, b } = this.found;
    if (!hunk.a.length && !hunk.b.length) return;
    if (this.isPageNumber(hunk)) {
      this.numbers.push(hunk);
      return;
    }
    const row = hunk.a.length ? this.rowOf('a', hunk.a[0]) : this.rowOf('b', hunk.b[0]);
    let [own, other] = [whole(a, hunk.a), whole(b, hunk.b)];
    const change: Unnamed = { kind: 'words', row, a: null, b: null };
    if (own.length && other.length) {
      const [flow, places] = [a, own];
      if (isShort(own) && isShort(other) && (FIGURE.test(a.words[own[0]].key) || FIGURE.test(b.words[other[0]].key))) {
        const side = neighbour(flow, places);
        const [i, j] = side > 0 ? [(own.at(-1) as number) + 1, (other.at(-1) as number) + 1] : [own[0] - 1, other[0] - 1];
        if (side && side === neighbour(b, other) && a.words[i].key === b.words[j]?.key)
          [own, other] =
            side > 0
              ? [
                  [...own, i],
                  [...other, j],
                ]
              : [
                  [i, ...own],
                  [j, ...other],
                ];
        else change.line = rowName(a, own[0]);
      }
    } else {
      const [flow, places] = own.length ? [a, own] : [b, other];
      if (isShort(places)) {
        const around = quoted(flow, amid(flow, places));
        if (around !== quoted(flow, places)) change.around = around;
        else change.line = rowName(flow, places[0]);
      }
    }
    if (!change.line) delete change.line;
    // It is quoted with what is beside it, and marked by itself.
    this.changes.push({ ...change, a: partOf(a, hunk.a, quoted(a, own)), b: partOf(b, hunk.b, quoted(b, other)), words: { a: hunk.a, b: hunk.b } });
  }

  /** Whether it is the number of a page that stands elsewhere among the others now, or how many there are. */
  private isPageNumber({ a: [i, ...restA], b: [j, ...restB] }: Hunk): boolean {
    if (i === undefined || j === undefined || restA.length || restB.length) return false;
    const { a, b } = this.found;
    // The first row of the text is as near to the edge, and a figure in it is one that somebody agreed on.
    if (!isOffText(a, i) || !isOffText(b, j)) return false;
    const [from, to] = [numberOf(a.words[i].key), numberOf(b.words[j].key)];
    if (from === null || to === null || !isNearEdge(a.words[i], this.pages.a[a.pages[i]].height) || !isNearEdge(b.words[j], this.pages.b[b.pages[j]].height))
      return false;
    const by = b.pages[j] - a.pages[i];
    return (by !== 0 && to - from === by) || (this.pages.a.length !== this.pages.b.length && from === this.pages.a.length && to === this.pages.b.length);
  }

  private tellNumbers(): void {
    if (!this.numbers.length) return;
    const { a, b } = this.found;
    this.changes.push({
      kind: 'numbers',
      row: this.rowOf('a', this.numbers[0].a[0]),
      a: partOf(
        a,
        this.numbers.flatMap(hunk => hunk.a),
        quoted(a, this.numbers[0].a),
      ),
      b: partOf(
        b,
        this.numbers.flatMap(hunk => hunk.b),
        quoted(b, this.numbers[0].b),
      ),
    });
  }

  /**
   * A figure that went into another column of its table says something else, though no word has changed. It is told from
   * a table that was only set wider by what stands above and below it.
   */
  private *tellShifted(): Generator<void, void> {
    const { a, b, ofA } = this.found;
    interface Cell {
      places: number[];
      others: number[];
      page: number;
      row: number;
      box: Rect;
      /** Where it is on the other side. */
      to: Rect;
      dx: number;
    }
    const cells: Cell[] = [];
    const onPage = new Map<number, Cell[]>();
    for (let i = 0; i < a.words.length;) {
      const { cell, row } = a.words[i];
      const places: number[] = [];
      for (; i < a.words.length && a.words[i].cell === cell && a.words[i].row === row && a.pages[i] === (a.pages[places[0]] ?? a.pages[i]); i += 1)
        places.push(i);
      const others = places.map(place => ofA[place]);
      const page = a.pages[places[0]];
      if (
        places.some(place => isCovered(a.words[place])) ||
        others.some(j => j < 0 || b.pages[j] !== this.pairs[this.rows.a.get(page) as number].b || b.words[j].row !== b.words[others[0]].row)
      )
        continue;
      const [from, to] = [places.map(place => boxOf(a.words[place])), others.map(j => boxOf(b.words[j]))].map(boxes => unionRect(boxes) as Rect);
      const own: Cell = { places, others, page, row, box: from, to, dx: to.x + to.w / 2 - from.x - from.w / 2 };
      cells.push(own);
      const beside = onPage.get(page);
      if (beside) beside.push(own);
      else {
        onPage.set(page, [own]);
        yield;
      }
    }
    for (const [n, cell] of cells.entries()) {
      const { size } = a.words[cell.places[0]];
      const beside = [cells[n - 1], cells[n + 1]].filter(mate => mate?.page === cell.page && mate.row === cell.row);
      if (!beside.length || beside.every(mate => Math.abs(mate.dx - cell.dx) <= COLUMN * size)) continue;
      yield;
      const column = (onPage.get(cell.page) as Cell[]).filter(
        mate =>
          mate.row !== cell.row &&
          Math.abs(mate.box.y - cell.box.y) < 12 * size &&
          mate.box.x < cell.box.x + cell.box.w &&
          mate.box.x + mate.box.w > cell.box.x,
      );
      if (!column.length || column.some(mate => Math.abs(mate.dx - cell.dx) <= COLUMN * size)) continue;
      // Set further to one side, it is still in its column.
      if (column.some(mate => mate.to.x < cell.to.x + cell.to.w && mate.to.x + mate.to.w > cell.to.x)) continue;
      const change: Unnamed = { kind: 'shifted', row: this.rows.a.get(cell.page) as number, a: partOf(a, cell.places), b: partOf(b, cell.others), by: cell.dx };
      const line = rowName(a, cell.places[0]);
      this.changes.push(line ? { ...change, line } : change);
    }
  }
}

const isSamePlace = (a: Part | null, b: Part | null): boolean => {
  if (!a || !b) return a === b;
  const [one, other] = [a.places[0].boxes[0], b.places[0].boxes[0]];
  // What is said of a page as a whole is said of no place on it.
  if (!one || !other) return one === other;
  return Math.abs(one.x - other.x) < AS_PLACED && Math.abs(one.y - other.y) < AS_PLACED;
};

/** Makes one of what is the same in the same place on page after page. */
export const gathered = <T extends Unnamed>(changes: readonly T[]): T[] => {
  const alike = new Map<string, T[][]>();
  for (const change of changes) {
    if (!isOnMany(change.kind)) continue;
    const name = JSON.stringify([change.kind, change.how, change.by, change.a?.text, change.b?.text, change.around, change.line, change.spot]);
    const groups = alike.get(name) ?? [];
    const group = groups.find(([first]) => isSamePlace(first.a, change.a) && isSamePlace(first.b, change.b));
    if (group) group.push(change);
    else groups.push([change]);
    alike.set(name, groups);
  }
  const joinedTo = new Map<T, T | null>();
  for (const group of [...alike.values()].flat()) {
    if (group.length < EVERYWHERE) continue;
    const [first, ...rest] = group;
    const all = (side: Side): Part | null => {
      const part = first[side];
      return part && { ...part, places: group.flatMap(change => change[side]?.places ?? []) };
    };
    joinedTo.set(first, { ...first, a: all('a'), b: all('b') });
    for (const change of rest) joinedTo.set(change, null);
  }
  return changes.flatMap(change => joinedTo.get(change) ?? (joinedTo.has(change) ? [] : [change]));
};

/**
 * The pages that only one of the two documents has, by their pairs. The words of any other page without a pair are in the
 * other document as well. Of those that are hidden that is not known here, or it would be told with the page.
 */
const aloneIn = ({ a, b, ofA, ofB }: TextFound, pairs: readonly PagePair[]): Set<number> => {
  const counts = { a: new Map<number, { own: number; matched: number }>(), b: new Map<number, { own: number; matched: number }>() };
  const isHidden = (i: number): boolean => i >= 0 && isCovered(a.words[i]);
  const count = (side: Side, page: number, isMatched: boolean): void => {
    const known = counts[side].get(page) ?? { own: 0, matched: 0 };
    known.own += 1;
    known.matched += isMatched ? 1 : 0;
    counts[side].set(page, known);
  };
  // The head and the foot of a page are the same on a page that was put in.
  for (const [i, other] of ofA.subarray(0, a.edge).entries()) if (!isHidden(i)) count('a', a.pages[i], other !== NONE);
  for (const [j, other] of ofB.subarray(0, b.edge).entries()) count('b', b.pages[j], other !== NONE && !isHidden(other));
  return new Set(
    pairs.flatMap(({ a: own, b: other }, row) => {
      if (own !== null && other !== null) return [];
      const known = own === null ? counts.b.get(other as number) : counts.a.get(own);
      return (known?.matched ?? 0) > CHANCE * (known?.own ?? 0) ? [] : [row];
    }),
  );
};

/**
 * Says what the words of the two documents tell. `apart` are words of the open one that were not compared, because their page
 * is held against a picture: what is hidden among them is not to be read elsewhere either.
 */
export function* tellWords(
  found: TextFound,
  pairs: readonly PagePair[],
  a: readonly PageRead[],
  b: readonly PageRead[],
  apart: readonly (readonly Word[])[] = [],
): Generator<void, WordsSaid> {
  const alone = aloneIn(found, pairs);
  const pagesAlone = new Set([...alone].map(row => pairs[row].a));
  yield;
  const covered = yield* coveredIn(found, pairs, { a, b }, page => pagesAlone.has(page), apart);
  return yield* new Teller(covered, pairs, { a, b }, alone).tell();
}
