//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { COVERED } from './hidden';
import type { PagePair } from './pairing';
import { isCovered, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** So near to the edge of its page is what every page has there, in parts of the height. */
const EDGE = 0.13;
/** So far apart it is still at the same height. In points. */
const SAME_HEIGHT = 6;

/** The number that a page has printed on it, also when it is a small Roman one. */
export const numberOf = (key: string): number | null => {
  if (/^\d{1,4}$/.test(key)) return Number(key);
  if (!/^[ivxl]{1,7}$/i.test(key)) return null;
  const worth: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 };
  const figures = [...key.toLowerCase()].map(letter => worth[letter]);
  return figures.reduce((sum, figure, i) => sum + (figure < (figures[i + 1] ?? 0) ? 0 - figure : figure), 0);
};

export const isNearEdge = ({ boxes: [{ y, h }] }: Pick<Word, 'boxes'>, height: number): boolean => y + h < EDGE * height || y > (1 - EDGE) * height;

/** So far from the text is a head or a foot, in heights of its type. */
const OFF = 1.5;

/** Between which heights the text of a page is, when something else stands above or below it by itself. */
export const bodyOf = ({ words, height }: PageRead): readonly [from: number, to: number] => {
  const sorted = [...words].sort((x, y) => x.boxes[0].y - y.boxes[0].y);
  const gaps: { above: number; below: number; isHead: boolean; isFoot: boolean }[] = [];
  let bottom = sorted[0]?.boxes[0].y ?? 0;
  for (const [i, word] of sorted.entries()) {
    const [{ y, h }] = word.boxes;
    if (y - bottom > OFF * h)
      gaps.push({ above: bottom, below: y, isHead: y < height / 2 && isNearEdge(sorted[i - 1], height), isFoot: y > height / 2 && isNearEdge(word, height) });
    bottom = Math.max(bottom, y + h);
  }
  const [first, last] = [gaps.at(0), gaps.at(-1)];
  return [first?.isHead ? first.above : 0, last?.isFoot ? last.below : height];
};

/** A row of words that is near the edge of its page. */
interface EdgeRow {
  page: number;
  places: number[];
  isHead: boolean;
  /** From the nearer edge. */
  y: number;
  /** Whether it stands by itself, with a space between it and the text. */
  isApart: boolean;
  /** What it is known by on other pages: what it says, and the same with the number of the page taken out. Nothing when all of it is redacted. */
  names: string[];
  /** The same word by word, with the number of the page as in `names`. */
  words: string[];
  /** Whether something in it is redacted. */
  isHidden: boolean;
}

interface PageRows {
  near: EdgeRow[];
  /** What the rows of the text say. */
  text: Set<string>;
}

const rowsOf = (read: PageRead, page: number, { length: count }: readonly PageRead[]): PageRows => {
  const { words, height } = read;
  const [from, to] = bodyOf(read);
  const rows = new Map<number, number[]>();
  for (const [i, { row }] of words.entries()) rows.set(row, [...(rows.get(row) ?? []), i]);
  const [near, text]: [EdgeRow[], Set<string>] = [[], new Set()];
  for (const places of rows.values()) {
    // Of what is redacted it is no matter how many words it has.
    const keys = places.filter((i, n) => !isCovered(words[i]) || !n || !isCovered(words[places[n - 1]])).map(i => words[i].key);
    if (!places.every(i => isNearEdge(words[i], height))) {
      text.add(keys.join(' '));
      continue;
    }
    const { y } = words[places[0]].boxes[0];
    const isHead = y < height / 2;
    const numbered = keys.flatMap((key, n) => {
      const number = numberOf(key);
      if (number === null) return [];
      const own = keys.with(n, `#${number - page}`);
      // And how many pages there are is another number when there is one more.
      const all = own.map((other, m) => (m !== n && other === `${count}` ? '#' : other));
      return [own.join(' '), ...(all.includes('#') ? [all.join(' ')] : [])];
    });
    const isHidden = keys.includes(COVERED);
    const names = keys.some(key => key !== COVERED) ? [keys.join(' '), ...numbered] : [];
    const own = keys.map(key => (numberOf(key) === null ? key : `#${(numberOf(key) as number) - page}`));
    near.push({ page, places, isHead, y: isHead ? y : y - height, isApart: y < from || y >= to, names, words: own, isHidden });
  }
  return { near, text };
};

const isBeside = (one: EdgeRow, other: EdgeRow): boolean => one.isHead === other.isHead && Math.abs(one.y - other.y) <= SAME_HEIGHT;
const isSame = (one: EdgeRow, other: EdgeRow): boolean => isBeside(one, other) && one.names.some(name => other.names.includes(name));
/** So few words, one of them its number, are beside what is redacted in a foot, and more are a row of the text. */
const IN_PART = 4;

/** The same when one of the two is redacted in part, and the other says the same before that and behind it. */
const isSameInPart = (one: EdgeRow, other: EdgeRow): boolean => {
  const [{ words }, { words: others }] = one.isHidden ? [one, other] : [other, one];
  const [from, to] = [words.indexOf(COVERED), words.length - 1 - words.lastIndexOf(COVERED)];
  if (from < 0 || from + to > IN_PART || others.length <= from + to || !words.some(word => /^#\d/.test(word)) || !isBeside(one, other)) return false;
  return (
    words.slice(0, from).every((word, i) => word === others[i]) && words.slice(words.length - to).every((word, i) => word === others[others.length - to + i])
  );
};

/** What is at the head or the foot of more than one page of a document. */
const recurring = (pages: readonly PageRows[]): Set<string> => {
  const known = new Map<string, EdgeRow[]>();
  const again = new Set<string>();
  for (const row of pages.flatMap(({ near }) => near)) {
    for (const name of row.names) {
      const place = `${row.isHead} ${name}`;
      const others = known.get(place) ?? [];
      if (others.some(other => other.page !== row.page && isBeside(row, other))) again.add(place);
      known.set(place, [...others.slice(-3), row]);
    }
  }
  return again;
};

/** Those of these rows that are the outermost of their page: from its edge inwards, up to the first line where there is none of them. */
const outermost = (near: readonly EdgeRow[], isMeant: (row: EdgeRow) => boolean): EdgeRow[] =>
  [true, false].flatMap(isHead => {
    const rows = near.filter(row => row.isHead === isHead).sort((x, y) => Math.abs(x.y) - Math.abs(y.y));
    const found: EdgeRow[] = [];
    while (rows.length) {
      const [first] = rows;
      const line = rows.splice(0, rows.filter(row => isBeside(row, first)).length);
      const meant = line.filter(isMeant);
      if (!meant.length) break;
      found.push(...meant);
    }
    return found;
  });

export interface Edges {
  /** For each page the places among its words that are its head and its foot. */
  a: Set<number>[];
  b: Set<number>[];
  /** The pages without another whose head and foot are those that the other document has on its pages. */
  known: { a: Set<number>; b: Set<number> };
}

/**
 * Finds the heads and the feet of pages: what is there on page after page, and the number of the page. They are no part of
 * the text, which runs on from one page to the next over them.
 */
export function* edgesOf(pagesOfA: readonly PageRead[], pagesOfB: readonly PageRead[], pairs: readonly PagePair[]): Generator<void, Edges> {
  const [a, b]: [PageRows[], PageRows[]] = [[], []];
  for (const [rows, pages] of [[a, pagesOfA] as const, [b, pagesOfB] as const])
    for (const [i, page] of pages.entries()) {
      rows.push(rowsOf(page, i, pages));
      yield;
    }
  const often = { a: recurring(a), b: recurring(b) };
  const isIn = (names: ReadonlySet<string>, row: EdgeRow): boolean => row.names.some(name => names.has(`${row.isHead} ${name}`));
  const edges: Edges = { a: a.map(() => new Set()), b: b.map(() => new Set()), known: { a: new Set(), b: new Set() } };
  const placesOf = (rows: readonly EdgeRow[]): Set<number> => new Set(rows.flatMap(({ places }) => places));

  for (const { a: i, b: j } of pairs) {
    const [one, other] = [i === null ? null : a[i], j === null ? null : b[j]];
    /** What the other page has in the midst of its text is text. */
    const own = (page: PageRows | null, beside: PageRows | null, others: readonly PageRows[]): EdgeRow[] =>
      outermost(
        page?.near ?? [],
        row =>
          ((isIn(often.a, row) || isIn(often.b, row)) && !beside?.text.has(row.names[0])) ||
          (row.isApart && Boolean(beside?.near.some(edge => edge.isApart && (isSame(row, edge) || isSameInPart(row, edge))))) ||
          (row.isApart && !beside && others.some(({ near }) => near.some(edge => edge.isApart && isSameInPart(row, edge)))),
      );
    const found = [own(one, other, b), own(other, one, a)];
    /** And what stands where the other has its foot is a foot that says something else. */
    const all = (page: PageRows | null, beside: PageRows | null, rows: readonly EdgeRow[], others: readonly EdgeRow[]): EdgeRow[] =>
      (page?.near ?? []).filter(row => rows.includes(row) || (others.some(edge => isBeside(row, edge)) && !beside?.text.has(row.names[0])));
    const [rowsOfA, rowsOfB] = [all(one, other, found[0], found[1]), all(other, one, found[1], found[0])];
    if (i !== null) edges.a[i] = placesOf(rowsOfA);
    if (j !== null) edges.b[j] = placesOf(rowsOfB);
    /** Whether the other document has all of these rows on its pages, or may have them under a redaction. */
    const isLike = (row: EdgeRow, edge: EdgeRow): boolean => isSame(row, edge) || ((row.isHidden || edge.isHidden) && isBeside(row, edge));
    const isKnown = (rows: readonly EdgeRow[], names: ReadonlySet<string>, pages: readonly PageRows[]): boolean =>
      rows.every(row => isIn(names, row) || pages.some(({ near }) => near.some(edge => isLike(row, edge))));
    if (i !== null && j === null && isKnown(rowsOfA, often.b, b)) edges.known.a.add(i);
    if (j !== null && i === null && isKnown(rowsOfB, often.a, a)) edges.known.b.add(j);
    yield;
  }
  return edges;
}
