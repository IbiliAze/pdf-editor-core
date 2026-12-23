//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { markerOf, numbersIn, type Marker } from './markers';
import { endOf, type Piece } from './piece';
import { isProse, rightOf } from './regions';
import { APART, cutRow, textOf, textOfParts, type Row } from './rows';
////////////////////////////////////////////////////////////////////////////////////////??

/** One row of running text. */
interface TextRow {
  text: string;
  /** Where it begins, after its marker. */
  x: number;
  right: number;
  baseline: number;
  size: number;
  bold: boolean;
  /** How wide its first word is: whether that had room in the row above. */
  first: number;
  marker: Marker | null;
  pieces: Piece[];
  /** Several things side by side, as in the head of a letter. The row is kept as it is. */
  isParted: boolean;
}

export interface Paragraph {
  kind: 'paragraph';
  text: string;
  size: number;
  bold: boolean;
  rows: number;
  /** Set at an angle, or otherwise not a part of what the page says in order. */
  aside?: boolean;
}

export interface Item {
  kind: 'item';
  text: string;
  marker: Marker;
  depth: number;
}

export interface TableBlock {
  kind: 'table';
  cells: string[][];
}

export type Block = Paragraph | Item | TableBlock;

/** What is usual in a document: a thing is a heading, or a new paragraph, only beside the rest. */
export interface Usual {
  /** Of the type of most of its words. */
  size: number;
  /** From one row to the next, in heights of the type. */
  pitch: number;
  /** Every word in it, in small letters. */
  words: ReadonlySet<string>;
}

const WORD = /[\p{L}\p{N}]+(?:[-‐][\p{L}\p{N}]+)*/gu;

/** `regions` are the parts of all pages: rows of two columns would seem to follow each other more closely than they do. */
export const usualOf = (regions: readonly Row[][]): Usual => {
  const letters = new Map<number, number>();
  const pitches: number[] = [];
  const words = new Set<string>();
  for (const region of regions) {
    for (const [i, row] of region.entries()) {
      for (const { size, text } of row.pieces) {
        const near = Math.round(size * 2) / 2;
        letters.set(near, (letters.get(near) ?? 0) + text.length);
      }
      for (const [word] of textOf(row.pieces).matchAll(WORD)) words.add(word.toLowerCase());
      const pitch = i ? (row.baseline - region[i - 1].baseline) / Math.max(row.size, region[i - 1].size) : 0;
      if (pitch >= 0.9 && pitch < 3) pitches.push(pitch);
    }
  }
  const [size] = [...letters].sort((a, b) => b[1] - a[1]).at(0) ?? [12];
  pitches.sort((a, b) => a - b);
  return { size, pitch: pitches[Math.floor(pitches.length / 5)] ?? 1.2, words };
};

const textRow = (row: Row, isInList: (marker: Marker) => boolean): TextRow => {
  const found = markerOf(row.pieces);
  const marker = found && (!found.number || isInList(found)) ? found : null;
  const pieces = marker ? row.pieces.slice(1) : row.pieces;
  const [{ text, width, x }] = pieces;
  const parts = cutRow({ pieces }, APART);
  return {
    isParted: parts.length > 1,
    text: textOfParts(parts),
    x,
    right: Math.max(...pieces.map(endOf)),
    baseline: row.baseline,
    size: row.size,
    bold: pieces.every(({ bold }) => bold),
    first: (width * (text.split(' ', 1)[0].length || 1)) / text.length,
    marker,
    pieces,
  };
};

/** Numbers that follow each other. One by itself is the beginning of a sentence, or a date. */
const listed = (rows: readonly Row[]): ((marker: Marker) => boolean) => {
  const seen = new Set(rows.flatMap(({ pieces }) => (markerOf(pieces)?.number ? numbersIn(pieces[0].text).map(({ style, value }) => `${style}${value}`) : [])));
  return ({ text }) => numbersIn(text).some(({ style, value }) => seen.has(`${style}${value + 1}`) || seen.has(`${style}${value - 1}`));
};

/** Two things of a size, though one of them was rounded on its way into the file. */
const SAME_SIZE = 0.08;
/** What a paragraph is set in by, and what may lie between its rows more than is usual. Both in heights of the type. */
const INDENT = 0.8;
const LOOSER = 1.25;

/** Whether the next word would have had room in this row, so that somebody began a new row on purpose. */
const hadRoom = (row: TextRow, next: TextRow, right: number): boolean => row.right + 0.3 * row.size + next.first < right - 0.2 * row.size;

/** Whether `next` goes on with what these rows began. */
const goesOn = (rows: readonly TextRow[], next: TextRow, right: number, { pitch: usual }: Usual): boolean => {
  const [first, last] = [rows[0], rows[rows.length - 1]];
  const size = Math.max(last.size, next.size);
  if (next.marker || Math.abs(last.size - next.size) > SAME_SIZE * size || (rows.every(({ bold }) => bold) !== next.bold && (next.bold || rows.length < 3)))
    return false;
  const own = rows.length > 1 ? (last.baseline - rows[rows.length - 2].baseline) / size : Math.max(usual, 1);
  if ((next.baseline - last.baseline) / size > LOOSER * Math.max(own, 1)) return false;

  const isNear = (a: number, b: number): boolean => Math.abs(a - b) < INDENT * size;
  if (first.marker) return next.x > first.x - INDENT * size || (isNear(next.x, first.marker.x) && !hadRoom(last, next, right));
  if (isNear(next.x, last.x)) return true;
  if (isNear((next.x + next.right) / 2, (last.x + last.right) / 2) || isNear(next.right, last.right)) return true;
  // Set in or out: the first row of a paragraph may be, and what follows it only when that row is full.
  return rows.length === 1 && !hadRoom(last, next, right);
};

const HYPHEN = /(\p{L}{2,})[-‐\u00AD]$/u;

/** Puts two rows together. A word that was parted at the end of a row is one again, if the document has it so elsewhere or most likely would. */
const spliced = (text: string, next: TextRow, isKept: boolean, { words }: Usual): string => {
  if (isKept) return `${text}\n${next.text}`;
  const [, begun] = HYPHEN.exec(text) ?? [];
  const rest = /^\p{Ll}+/u.exec(next.text)?.[0];
  if (!begun || !rest) return `${text} ${next.text}`;
  const isWritten = words.has(`${begun}-${rest}`.toLowerCase()) && !words.has((begun + rest).toLowerCase());
  return (isWritten ? text : text.slice(0, -1)) + next.text;
};

const textOfRows = (rows: readonly TextRow[], right: number, usual: Usual): string => {
  // A paragraph of its own width ends where its own rows do.
  const edge = !rows.some(({ isParted }) => isParted) && isProse(rows.map(({ pieces }) => pieces)) ? Math.max(...rows.map(row => row.right)) : right;
  return rows.slice(1).reduce((text, row, i) => spliced(text, row, row.isParted || rows[i].isParted || hadRoom(rows[i], row, edge), usual), rows[0].text);
};

/** Puts rows together into paragraphs and the items of lists. `right` is as far as anything reaches in the column they are in. */
export const flowOf = (rows: readonly Row[], usual: Usual, right = rightOf(rows.flatMap(({ pieces }) => pieces))): Block[] => {
  const isInList = listed(rows);
  const all = rows.map(row => textRow(row, isInList));
  const groups: TextRow[][] = [];
  for (const row of all) {
    const open = groups.at(-1);
    if (open && goesOn(open, row, right, usual)) open.push(row);
    else groups.push([row]);
  }

  /** Where the dots of the lists stand that the last item was in. */
  let indents: number[] = [];
  return groups.map((group): Block => {
    const [{ marker, size, text }] = group;
    const bold = group.every(row => row.bold);
    // A number before a heading is a part of it.
    const isHeading = bold || size > usual.size * (1 + 2 * SAME_SIZE);
    if (!marker || (marker.number && isHeading)) {
      indents = [];
      const said = textOfRows(group, right, usual);
      return { kind: 'paragraph', text: marker ? `${marker.text} ${said}` : said, size, bold: bold && text.length > 0, rows: group.length };
    }
    indents = [...indents.filter(x => x < marker.x - INDENT * size), marker.x];
    return { kind: 'item', text: textOfRows(group, right, usual), marker, depth: indents.length - 1 };
  });
};
