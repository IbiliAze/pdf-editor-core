//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { gridsIn, type Grid } from './grid';
import { endOf, type Piece } from './piece';
import { isProse } from './regions';
import { cutRow, textOf, type Row } from './rows';
import { isLineDown, linesAcross, type Rules } from './rules';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Table {
  /** Which rows of the page it takes: from this one to before that one. */
  from: number;
  to: number;
  cells: string[][];
}

type Stretch = readonly [from: number, to: number];

/** The least that parts two columns, in heights of the type. Between two words of a sentence there is a third of it. */
const PARTED = 0.65;
/** How far below a row the next one of its table may be, and how much further than the rows before were apart. */
const FURTHEST = 3.6;
/** Rows of one cell between those of several: a cell that takes several lines, or a title over a group of rows. */
const MOST_SINGLE = 3;

/** Where a row has nothing, between its own beginning and end. */
const gapsOf = (row: Row): Stretch[] => {
  const parts = cutRow(row, PARTED);
  return parts.slice(1).map((part, i): Stretch => [Math.max(...parts[i].map(endOf)), part[0].x]);
};
const isBroken = (row: Row): boolean => gapsOf(row).length > 0;

const inkOf = (row: Row): Stretch[] => cutRow(row, PARTED).map((part): Stretch => [part[0].x, Math.max(...part.map(endOf))]);

/** What is left of these stretches when this ink is taken out of them. */
const without = (free: readonly Stretch[], ink: readonly Stretch[]): Stretch[] =>
  ink.reduce<Stretch[]>(
    (left, [from, to]) =>
      left.flatMap(([a, b]): Stretch[] =>
        to <= a || from >= b ? [[a, b]] : [...(from > a ? [[a, from] as const] : []), ...(to < b ? [[to, b] as const] : [])],
      ),
    [...free],
  );

/**
 * Where the columns part: stretches that nearly every row leaves free, and that many rows have something on both sides of.
 * A heading may stand over two columns.
 */
const riversOf = (rows: readonly Row[], size: number): Stretch[] => {
  const broken = rows.filter(isBroken);
  const allowed = broken.length < 4 ? 0 : Math.max(1, Math.floor(broken.length * 0.15));
  const needed = Math.max(2, broken.length * 0.4);
  const edges = [...new Set(broken.flatMap(row => inkOf(row).flat()))].sort((a, b) => a - b);
  const rivers: { from: number; to: number; blocked: number }[][] = [];
  for (const [i, from] of edges.slice(0, -1).entries()) {
    const to = edges[i + 1];
    const middle = (from + to) / 2;
    const blocked = broken.filter(row => inkOf(row).some(([a, b]) => a < middle && b > middle)).length;
    const parted = broken.filter(row => gapsOf(row).some(([a, b]) => a < middle && b > middle)).length;
    if (blocked > allowed || parted < Math.min(needed, broken.length)) continue;
    const part = { from, to, blocked };
    const last = rivers.at(-1);
    if (last?.at(-1)?.to === from) last.push(part);
    else rivers.push([part]);
  }
  return rivers.flatMap((river): Stretch[] => {
    // Where the fewest rows are in the way is where the columns part, however far to the side the others leave free.
    const least = Math.min(...river.map(({ blocked }) => blocked));
    const clear = river.filter(({ blocked }) => blocked === least);
    const widest = clear.sort((a, b) => b.to - b.from - (a.to - a.from))[0];
    return widest.to - widest.from >= PARTED * size * 0.8 ? [[widest.from, widest.to]] : [];
  });
};

/** In bold or in larger type, when the other is not. */
const isMarked = (row: Row, other: Row): boolean =>
  row.size > 1.08 * other.size || (row.pieces.every(({ bold }) => bold) && !other.pieces.every(({ bold }) => bold));

/** Rows that could be of one table, from this one on: near each other, and leaving at least one stretch free between them. */
const reachFrom = (rows: readonly Row[], start: number, rules: Rules): number => {
  let free = gapsOf(rows[start]);
  let end = start + 1;
  let single = 0;
  for (let i = start + 1; i < rows.length; i += 1) {
    const [before, row] = [rows[i - 1], rows[i]];
    const [left, right] = [
      Math.min(...rows.slice(start, i).map(({ pieces }) => pieces[0].x)),
      Math.max(...rows.slice(start, i).flatMap(({ pieces }) => pieces.map(endOf))),
    ];
    const isRuled = linesAcross(rules, left, right, before.baseline, row.baseline).length > 0;
    const step = row.baseline - before.baseline;
    if (step > (isRuled ? 2 * FURTHEST : FURTHEST) * Math.max(row.size, before.size)) break;
    if (!isBroken(row)) {
      // The heading of whatever comes after it, and not a title over some of the rows.
      const steps = rows
        .slice(start + 1, i)
        .map((one, n) => one.baseline - rows[start + n].baseline)
        .sort((a, b) => a - b);
      const usual = steps[Math.floor(steps.length / 2)] ?? step;
      if (step > 1.4 * usual && !isRuled && isMarked(row, rows[start + 1])) break;
      single += 1;
      if (single > MOST_SINGLE) break;
      continue;
    }
    const left2 = without(free, inkOf(row)).filter(([a, b]) => b - a >= PARTED * row.size * 0.8);
    if (!left2.length) break;
    free = left2;
    single = 0;
    end = i + 1;
  }
  return end;
};

const NUMBER = /^[(+\-–−]?\s?(?:[£$€¥₹]|[A-Z]{3}\s)?\s?[\d.][\d\s.,'’]*\s?(?:%|[£$€¥₹]|[A-Z]{3}|[a-zA-Z]{1,2}²?)?\)?$/u;
const DATE = /^(?:\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|\d{1,2}\.? \p{Lu}?\p{L}{2,8}\.? \d{2,4})$/u;
const NOTHING = /^[-–—]?$/;
const MARKER = /^(?:[^\p{L}\p{N}]|\(?(?:\d{1,3}|\p{L}|[ivxIVX]{1,4})[.)]|\d{1,2})$/u;

export const isFigure = (cell: string): boolean => NUMBER.test(cell) || DATE.test(cell);

/** Whether a column is one of figures, a total or a word among them left aside. */
export const isOfFigures = (rows: readonly (readonly string[])[], column: number): boolean => {
  const own = rows.map(row => row[column]).filter(cell => !NOTHING.test(cell));
  return own.length > 1 && own.filter(isFigure).length >= 0.7 * own.length;
};

interface Shape {
  rows: readonly Row[];
  rivers: readonly Stretch[];
  /** Each row's pieces by column. */
  parts: Piece[][][];
  cells: string[][];
}

/** Cuts the rows at the rivers. What lies over one of them belongs to the column that has the most of it. */
const shapeOf = (rows: readonly Row[], rivers: readonly Stretch[]): Shape => {
  const edges = [-Infinity, ...rivers.map(([from, to]) => (from + to) / 2), Infinity];
  const parts = rows.map(row => {
    const columns: Piece[][] = rivers.map(() => []);
    columns.push([]);
    for (const segment of cutRow(row, PARTED)) {
      const [from, to] = [segment[0].x, Math.max(...segment.map(endOf))];
      const shares = columns.map((_, i) => Math.min(to, edges[i + 1]) - Math.max(from, edges[i]));
      columns[shares.indexOf(Math.max(...shares))].push(...segment);
    }
    return columns;
  });
  return { rows, rivers, parts, cells: parts.map(columns => columns.map(textOf)) };
};

/**
 * How much speaks for a table, and not for things that happen to stand side by side, such as two addresses at the head of
 * a letter or its text in two columns. Lines around the cells, columns of figures and a heading say so; that some words are
 * beside others does not.
 */
const evidenceFor = (shape: Shape, rules: Rules): number => {
  const { rows, rivers, parts, cells } = shape;
  const columns = rivers.length + 1;
  const pieces = rows.flatMap(row => row.pieces);
  const [left, right] = [Math.min(...pieces.map(({ x }) => x)), Math.max(...pieces.map(endOf))];
  const [first, last] = [rows[0], rows[rows.length - 1]];
  const [top, bottom] = [first.baseline - 2.5 * first.size, last.baseline + 2 * last.size];
  const across = linesAcross(rules, left, right, top, bottom);
  const between = rows.slice(1).filter((row, i) => across.some(y => y > rows[i].baseline && y < row.baseline)).length;

  let evidence = 0;
  if (between >= Math.max(1, (rows.length - 1) * 0.4)) evidence += 3;
  else if (across.length > 1 && between > 0) evidence += 2;
  if (rivers.some(([from, to]) => isLineDown(rules, from - 1, to + 1, first.baseline - first.size, last.baseline))) evidence += 3;

  const isRuled = evidence > 0;
  // Without lines, most rows of a table have something in several columns: things that only stand side by side do not.
  if (!isRuled && rows.filter(isBroken).length < 0.6 * rows.length) evidence -= 3;

  const all = Array.from({ length: columns }, (_, i) => i);
  const figures = all.filter(column => isOfFigures(cells.slice(1), column));
  evidence += Math.min(4, 2 * figures.length);
  // Figures that end at one place are set as in accounts.
  const isAccount = (column: number): boolean => {
    const ends = parts.slice(1).flatMap(row => (row[column].length ? [endOf(row[column].at(-1)!)] : []));
    const starts = parts.slice(1).flatMap(row => (row[column].length ? [row[column][0].x] : []));
    const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
    return ends.length > 1 && spread(ends) < 0.3 * first.size && spread(starts) > spread(ends);
  };
  if (figures.some(isAccount)) evidence += 1;

  const isBold = (row: readonly Piece[][]): boolean => row.flat().every(({ bold }) => bold);
  if (isBold(parts[0]) && parts.slice(1).some(row => !isBold(row)) && cells[0].filter(Boolean).length > 1) evidence += 2;
  const isLabelled = (test: (cell: string, row: readonly Piece[][]) => boolean): boolean => {
    const own = cells.flatMap((row, i) => (row[0] ? [test(row[0], parts[i])] : []));
    return own.length > 1 && own.filter(Boolean).length >= 0.8 * own.length;
  };
  if (columns === 2 && (isLabelled(cell => cell.endsWith(':')) || isLabelled((_, row) => row[0].every(({ bold }) => bold) && row[1].some(({ bold }) => !bold))))
    evidence += 2;

  evidence += Number(columns > 2) + Number(columns > 3) + Number(rows.length > 3) + Number(rows.length > 7);
  if (all.filter(column => isProse(parts.map(row => row[column]))).length > 1 && evidence < 6) evidence -= 5;
  if (columns === 2 && !isRuled && isLabelled(cell => MARKER.test(cell))) evidence -= 9;
  return evidence;
};

const ENOUGH = 3;

/** Rows that stand as near as the lines of one cell do. */
const TIGHT = 1.35;

/** What these rows, which stand together, are as rows of the table. `most` is how many full ones may still be one whose cells all take several lines. */
const rowsIn = ({ rows, parts, cells }: Shape, group: readonly number[], most: number): string[][] => {
  const filled = (i: number): number => cells[i].filter(Boolean).length;
  const step = (i: number): number => (rows[i].baseline - rows[i - 1].baseline) / Math.max(rows[i].size, rows[i - 1].size);
  const merged = (some: readonly number[]): string[] =>
    cells[0].map((_, column) =>
      some
        .map(i => cells[i][column])
        .filter(Boolean)
        .join(' '),
    );
  const full = group.filter(i => filled(i) >= Math.max(2, cells[0].length * 0.6)).length;
  // Sentences that go on from row to row are of one cell each, however many rows they take.
  const isRunning = cells[0].some((_, column) => isProse(group.map(i => parts[i][column])));
  if (full <= 1 || (most > 1 && (full <= most || isRunning) && group.slice(1).every(i => step(i) <= TIGHT))) return [merged(group)];
  // Several rows. One that has a single cell, right under another, still goes on in that.
  const own: number[][] = [];
  for (const i of group) {
    const isMore = own.length > 0 && filled(i) === 1 && !parts[i][0].length && step(i) <= TIGHT;
    if (isMore) own.at(-1)?.push(i);
    else own.push([i]);
  }
  return own.map(merged);
};

/** Puts the lines of a cell that takes several back into one: those between two lines across, or those that stand near each other when the rows do not. */
const joined = (shape: Shape, rules: Rules): string[][] => {
  const { rows } = shape;
  const pieces = rows.flatMap(row => row.pieces);
  const across = linesAcross(rules, Math.min(...pieces.map(({ x }) => x)), Math.max(...pieces.map(endOf)), rows[0].baseline, rows[rows.length - 1].baseline);
  const steps = rows.slice(1).map((row, i) => (row.baseline - rows[i].baseline) / Math.max(row.size, rows[i].size));
  const hasRoom = steps.some(step => step > TIGHT * 1.2);
  const isParted = (i: number): boolean =>
    across.length >= Math.max(1, rows.length * 0.25) ? across.some(y => y > rows[i - 1].baseline && y < rows[i].baseline) : !hasRoom || steps[i - 1] > TIGHT;

  const groups: number[][] = [];
  for (const [i] of rows.entries()) {
    if (i && !isParted(i)) groups.at(-1)?.push(i);
    else groups.push([i]);
  }
  return groups.flatMap(group => rowsIn(shape, group, 1));
};

/** How much of a grid has something in it, at the least. The lines behind a chart are one too, with its curves in it. */
const FILLED = 0.4;

/** The table in a grid, whose lines say which words are of one cell. */
const tableInGrid = (rows: readonly Row[], { xs, ys }: Grid): Table | null => {
  const [top, bottom] = [ys[0], ys[ys.length - 1]];
  const from = rows.findIndex(({ baseline }) => baseline > top);
  const to = rows.findLastIndex(({ baseline }) => baseline < bottom) + 1;
  if (from < 0 || to <= from) return null;
  const own = rows.slice(from, to);
  const inner = xs.slice(1, -1);
  const columnOf = ({ x, width }: Piece): number => inner.filter(line => line < x + Math.min(width / 2, 6)).length;
  const parts = own.map(({ pieces }) => {
    const columns: Piece[][] = [[], ...inner.map(() => [])];
    for (const piece of pieces) columns[columnOf(piece)].push(piece);
    return columns;
  });
  const shape: Shape = { rows: own, rivers: inner.map((x): Stretch => [x, x]), parts, cells: parts.map(columns => columns.map(textOf)) };

  const bands = ys.slice(1).map((line, i) => own.flatMap(({ baseline }, n) => (baseline > ys[i] && baseline <= line ? [n] : [])));
  const cells = bands.filter(({ length }) => length).flatMap(band => rowsIn(shape, band, 3));
  const columns = xs.slice(1).filter((_, column) => cells.some(row => row[column]));
  const filled = cells.flat().filter(Boolean).length / (Math.max(cells.length, ys.length - 1) * (xs.length - 1));
  return cells.length > 1 && columns.length > 1 && filled >= FILLED ? { from, to, cells } : null;
};

/** The tables among these rows. */
export const tablesIn = (rows: readonly Row[], rules: Rules): Table[] => {
  const tables: Table[] = [];
  let start = 0;
  const lookIn = (end: number): void => {
    while (start < end) {
      const found = isBroken(rows[start]) ? tableFrom(rows.slice(0, end), start, rules) : null;
      if (found) tables.push(found);
      start = found?.to ?? start + 1;
    }
  };
  for (const grid of gridsIn(rules)) {
    const found = tableInGrid(rows, grid);
    if (!found || found.from < start) continue;
    lookIn(found.from);
    tables.push(found);
    start = found.to;
  }
  lookIn(rows.length);
  return tables;
};

const tableFrom = (rows: readonly Row[], start: number, rules: Rules): Table | null => {
  const end = reachFrom(rows, start, rules);
  const own = rows.slice(start, end);
  if (own.filter(isBroken).length < 2) return null;
  const size = own.map(row => row.size).sort((a, b) => a - b)[Math.floor(own.length / 2)];
  const rivers = riversOf(own, size);
  if (!rivers.length) return null;
  const shape = shapeOf(own, rivers);
  return evidenceFor(shape, rules) >= ENOUGH ? { from: start, to: end, cells: joined(shape, rules).filter(row => row.some(Boolean)) } : null;
};
