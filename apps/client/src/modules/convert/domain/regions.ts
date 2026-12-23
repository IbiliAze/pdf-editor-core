//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { gridsIn, type Grid } from './grid';
import { endOf, type Piece } from './piece';
import { rowsOf, textOf, type Row } from './rows';
import { wholeLines, type Rules } from './rules';
////////////////////////////////////////////////////////////////////////////////////////??

/** What stands left and right of a place, over some rows. */
interface Sides {
  left: Piece[][];
  right: Piece[][];
}

/** The least that is free between two columns of text, in heights of the type. */
const GUTTER = 0.6;
/** Where one side pauses this long while the other goes on, something ends. */
const PAUSE = 4;
/** And this is the space between two paragraphs. */
const PARAGRAPH = 1.75;

const isLeftOf =
  (x: number) =>
  (piece: Piece): boolean =>
    piece.x < x;

/** What no column of text goes through: the lines across a page, and the tables that lines make. */
interface Barriers {
  across: readonly { y: number; from: number; to: number }[];
  grids: readonly Grid[];
}

/** Nothing of the row stands at `x`, or in the gutter before it, and the row is not one of a table that is drawn with lines. */
const isFreeAt = ({ pieces, baseline, size }: Row, x: number, { across, grids }: Barriers): boolean => {
  if (pieces.some(piece => piece.x < x && endOf(piece) > x - GUTTER * size)) return false;
  if (grids.some(({ xs, ys }) => ys.length > 2 && x > xs[0] && x < xs[xs.length - 1] && baseline > ys[0] && baseline < ys[ys.length - 1])) return false;
  const over = across.filter(({ from, to }) => from < x - size && to > x + size);
  return !(over.some(({ y }) => y <= baseline && y > baseline - 3 * size) && over.some(({ y }) => y > baseline && y < baseline + 3 * size));
};

const sidesOf = (rows: readonly Row[], x: number): Sides => ({
  left: rows.map(({ pieces }) => pieces.filter(isLeftOf(x))),
  right: rows.map(({ pieces }) => pieces.filter(piece => !isLeftOf(x)(piece))),
});

const widthOf = (pieces: readonly Piece[]): number => Math.max(...pieces.map(endOf)) - pieces[0].x;

/** Rows of sentences: long ones, most of which reach nearly as far as the longest. */
export const isProse = (rows: readonly Piece[][]): boolean => {
  const own = rows.filter(({ length }) => length);
  if (own.length < 3) return false;
  const widths = own.map(widthOf);
  const widest = Math.max(...widths);
  const letters = own.reduce((sum, pieces) => sum + textOf(pieces).length, 0) / own.length;
  return letters >= 20 && widths.filter(width => width > 0.7 * widest).length >= own.length / 2;
};

/** Two columns are read one after the other when both are text, or when their rows have nothing to do with each other. */
const areColumns = ({ left, right }: Sides): boolean => {
  const [lefts, rights] = [left, right].map(side => side.filter(({ length }) => length).length);
  if (Math.min(lefts, rights) < 3) return false;
  if (isProse(left) && isProse(right)) return true;
  // In a table each name has something beside it, at the same height to a hair. Otherwise few rows are, and by chance.
  const shared = left.filter((pieces, i) =>
    pieces.some(({ baseline, size }) => right[i].some(other => Math.abs(other.baseline - baseline) < 0.1 * size)),
  ).length;
  const fewer = Math.min(lefts, rights);
  return fewer > 3 && shared < 0.7 * fewer;
};

/** Cuts rows that all leave `x` free where a side begins again after a pause, and before and after the part that both sides have. */
const partsOf = (rows: readonly Row[], from: number, to: number, x: number): [number, number][] => {
  const cuts = new Set<number>();
  const own = rows.slice(from, to);
  const { left, right } = sidesOf(own, x);
  const at = [left, right].map(side => side.flatMap((pieces, i) => (pieces.length ? [i] : [])));
  for (const side of at) {
    for (const [i, row] of side.slice(1).entries()) if (row - side[i] > 1 && own[row].baseline - own[side[i]].baseline > PAUSE * own[row].size) cuts.add(row);
  }
  const both = at.every(({ length }) => length);
  if (both) {
    const isApart = (before: Row, row: Row): boolean => row.baseline - before.baseline > PARAGRAPH * row.size;
    // What stands alone before the other side begins, or after it has ended, is over or under them both when there is a space between.
    const [first, last] = [Math.max(...at.map(side => side[0])), Math.min(...at.map(side => side[side.length - 1]))];
    const early = at[0][0] < first ? at[0] : at[1];
    const next = early.findIndex(i => i >= first);
    if (next > 0 && isApart(own[early[next - 1]], own[early[next]])) cuts.add(first);
    const below = own.findIndex((row, i) => i > last && isApart(own[i - 1], row));
    if (below > 0) cuts.add(below);
  }
  const edges = [0, ...[...cuts].filter(cut => cut > 0 && cut < own.length).sort((a, b) => a - b), own.length];
  return edges.slice(1).map((end, i) => [from + edges[i], from + end]);
};

interface Band {
  from: number;
  to: number;
  x: number;
}

/** The tallest part of these rows that is in two columns. */
const bandIn = (rows: readonly Row[], barriers: Barriers): Band | null => {
  const starts = new Set(
    rows.flatMap(({ pieces, size }) => pieces.slice(1).flatMap((piece, i) => (piece.x - endOf(pieces[i]) > GUTTER * size ? [Math.round(piece.x)] : []))),
  );
  // Where the rows of two columns stand at different heights, no row has the gap in it.
  for (const { pieces } of rows) starts.add(Math.round(pieces[0].x));
  let best: Band | null = null;
  for (const start of starts) {
    const x = start - 1;
    const free = rows.map(row => isFreeAt(row, x, barriers));
    let from = 0;
    while (from < rows.length) {
      if (!free[from]) {
        from += 1;
        continue;
      }
      let to = from;
      while (to < rows.length && free[to]) to += 1;
      for (const [a, b] of partsOf(rows, from, to, x))
        if (b - a > (best ? best.to - best.from : 2) && areColumns(sidesOf(rows.slice(a, b), x))) best = { from: a, to: b, x };
      from = to;
    }
  }
  return best;
};

export interface Region {
  rows: Row[];
  /** How far its rows may reach: a short one is short on purpose only when there was room for more. */
  right: number;
}

export const rightOf = (pieces: readonly Piece[]): number => Math.max(...pieces.map(endOf));

const partedAt = (pieces: readonly Piece[], barriers: Barriers, right: number): Region[] => {
  if (!pieces.length) return [];
  const rows = rowsOf(pieces);
  const band = bandIn(rows, barriers);
  if (!band) return [{ rows, right }];
  const inside = rows.slice(band.from, band.to).flatMap(row => row.pieces);
  const isLeft = isLeftOf(band.x);
  const [lefts, rights] = [inside.filter(isLeft), inside.filter(piece => !isLeft(piece))];
  return [
    ...partedAt(
      rows.slice(0, band.from).flatMap(row => row.pieces),
      barriers,
      right,
    ),
    ...partedAt(lefts, barriers, Math.max(rightOf(lefts), band.x - 2 * rows[band.from].size)),
    ...partedAt(rights, barriers, right),
    ...partedAt(
      rows.slice(band.to).flatMap(row => row.pieces),
      barriers,
      right,
    ),
  ];
};

/** The parts of a page, in the order they are read: what stands in columns one column after the other, and the rest row by row. */
export const regionsOf = (pieces: readonly Piece[], rules: Rules): Region[] =>
  partedAt(pieces, { across: wholeLines(rules), grids: gridsIn(rules) }, rightOf(pieces));
