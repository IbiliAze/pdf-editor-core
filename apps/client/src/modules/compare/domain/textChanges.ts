//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { inColumns } from './columns';
import { edgesOf } from './edges';
import { ELSEWISE, IN_ORDER, NONE, ON_MOVED_PAGE, ON_SAME_PAGE, runsOf, type Hunk, type Stretch, type TextFound, type Work } from './found';
import { COVERED_TEXT, Names } from './hidden';
import { matchKeys } from './match';
import { findMoves } from './moves';
import type { PagePair } from './pairing';
import { isOneText, type Flow } from './quote';
import { findStill } from './still';
import { sureIn } from './sure';
import { isCovered, lettersIn, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

const SENTENCE_END = /[.;:!?]$/;

interface Laid {
  flow: Flow;
  /** For each page the places of its text, and those of its head and its foot. */
  text: number[][];
  edge: number[][];
}

/** Puts the text of all pages in one row, so that it runs on over the end of a page, and what is at the edges of the pages behind it. */
const laidOf = (pages: readonly PageRead[], edges: readonly ReadonlySet<number>[]): Laid => {
  const words: Word[] = [];
  const at: number[] = [];
  const put = (isEdge: boolean): number[][] =>
    pages.map((page, n) =>
      page.words.flatMap((word, i) => {
        if (edges[n].has(i) !== isEdge) return [];
        words.push(word);
        at.push(n);
        return [words.length - 1];
      }),
    );
  const text = put(false);
  const { length } = words;
  return { flow: { words, pages: at, edge: length }, text, edge: put(true) };
};

/** Puts a word together again that was parted at the end of a row, when either document has it whole somewhere. */
const mended = (words: readonly Word[], names: Names): Word[] => {
  const whole: Word[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const [word, hyphen, rest] = [words[i], words[i + 1], words[i + 2]];
    const isParted = hyphen && !hyphen.spaced && hyphen.row === word.row && rest && rest.row !== word.row;
    const own = isParted ? names.whole(word, hyphen, rest) : null;
    if (own) {
      const { hasHyphen, ...spelled } = own;
      const text = spelled.hidden ? COVERED_TEXT : `${word.text}${hasHyphen ? '-' : ''}${rest.text}`;
      whole.push({ ...word, ...spelled, text, boxes: [...word.boxes, ...hyphen.boxes, ...rest.boxes] });
      i += 2;
    } else whole.push(word);
  }
  return whole;
};

/** Whether what lies between these words is no more than the end of a row: a change does not reach from one cell of a table into the next. */
const isRunning = (flow: Flow, places: readonly number[]): boolean => places.slice(1).every((place, i) => isOneText(flow, places[i], place));

type Pair = readonly [i: number, j: number];

interface Gap {
  a: readonly [from: number, to: number];
  b: readonly [from: number, to: number];
  /** Before which of the pairs it is. */
  at: number;
}

/** What lies between the words of a stretch that both have. */
const gapsIn = (pairs: readonly Pair[], { a, b }: Stretch): Gap[] => {
  const gaps: Gap[] = [];
  let [i, j] = [0, 0];
  for (const [at, [p, q]] of [...pairs, [a.length, b.length] as const].entries()) {
    if (p > i || q > j) gaps.push({ a: [i, p], b: [j, q], at });
    [i, j] = [p + 1, q + 1];
  }
  return gaps;
};

/**
 * Two changes with a word or two between them that happen to be the same are one change: a sentence that was written anew
 * is not read out as what is left of the old one.
 */
const withoutChance = (a: Flow, b: Flow, stretch: Stretch, pairs: readonly Pair[]): Pair[] => {
  const letters = (flow: Flow, own: readonly number[], [from, to]: readonly [number, number]): number =>
    lettersIn(own.slice(from, to).map(place => flow.words[place]));
  const isHidden = (place: number): boolean => isCovered(a.words[place]);
  // Beside something hidden it is only what can be seen that was written anew.
  const sizeOf = ({ a: own, b: other }: Gap): number => {
    const seen = stretch.a.slice(...own).filter(place => !isHidden(place));
    return seen.length < own[1] - own[0] ? lettersIn(seen.map(place => a.words[place])) : Math.max(letters(a, stretch.a, own), letters(b, stretch.b, other));
  };
  const isJoined = (first: Gap, last: Gap): boolean =>
    // Two hidden words that are the same are the same place.
    !stretch.a.slice(first.a[1], last.a[0]).some(isHidden) &&
    isRunning(a, stretch.a.slice(Math.max(0, first.a[0] - 1), last.a[1])) &&
    isRunning(b, stretch.b.slice(Math.max(0, first.b[0] - 1), last.b[1]));

  const dropped = new Set<number>();
  let open: Gap | null = null;
  for (const next of gapsIn(pairs, stretch)) {
    const between: number = open ? letters(a, stretch.a, [open.a[1], next.a[0]]) : Infinity;
    if (open && next.at - open.at <= 3 && between <= Math.min(sizeOf(open), sizeOf(next)) && isJoined(open, next)) {
      for (let at = open.at; at < next.at; at += 1) dropped.add(at);
      open = { a: [open.a[0], next.a[1]], b: [open.b[0], next.b[1]], at: next.at };
    } else open = next;
  }
  return pairs.filter((_pair, at) => !dropped.has(at));
};

/**
 * Where words were put in that begin or end as those beside them do, nothing tells which of them are the new ones. They are
 * taken from where a sentence begins, or a row, as somebody would.
 */
const settled = ({ a, b, names }: Work, stretch: Stretch, pairs: readonly Pair[]): Pair[] => {
  const after = pairs.map((pair): [number, number] => [...pair]);
  for (const gap of gapsIn(pairs, stretch)) {
    const side = gap.a[0] === gap.a[1] ? 1 : gap.b[0] === gap.b[1] ? 0 : null;
    if (side === null) continue;
    const [flow, known, own, [from, to]] = side ? [b, names.b, stretch.b, gap.b] : [a, names.a, stretch.a, gap.a];
    const word = (i: number): Word => flow.words[own[i]];
    const isSame = (i: number, j: number): boolean => known[own[i]] === known[own[j]];
    const worth = (i: number): number =>
      i ? (SENTENCE_END.test(word(i - 1).key) ? 3 : 0) + (word(i - 1).row === word(i).row ? 0 : 1) + (word(i).spaced ? 1 : 0) : 5;
    /** How far from where it was found, and below 0 for further back. */
    let best = 0;
    for (let by = 1; by <= gap.at && after[gap.at - by][side] === from - by && isSame(from - by, to - by); by += 1)
      if (worth(from - by) > worth(from + best)) best = 0 - by;
    for (let by = 0; after[gap.at + by]?.[side] === to + by && isSame(from + by, to + by); by += 1)
      if (worth(from + by + 1) > worth(from + best)) best = by + 1;
    for (let by = 1; by <= 0 - best; by += 1) after[gap.at - by][side] = to - by;
    for (let by = 0; by < best; by += 1) after[gap.at + by][side] = from + by;
  }
  return after;
};

/** Finds what one stretch has in common, and notes for every word which it is on the other side. */
function* matchStretch(work: Work, known: Names, stretch: Stretch): Generator<void, void> {
  const { a, b, names, ofA, ofB, how } = work;
  const matches = yield* matchKeys(
    stretch.a.map(place => names.a[place]),
    stretch.b.map(place => names.b[place]),
    name => known.worth(name),
  );
  for (const [n, m] of settled(work, stretch, withoutChance(a, b, stretch, matches))) {
    const [i, j] = [stretch.a[n], stretch.b[m]];
    [ofA[i], ofB[j], how[i]] = [j, i, stretch.isMoved ? ON_MOVED_PAGE : IN_ORDER];
  }
}

/** What lies between the words that both have in the same order, less what has its other elsewhere. */
const hunksOf = ({ ofA, ofB, how, stretches }: Work): Hunk[] =>
  stretches.flatMap(stretch => {
    const places = new Map(stretch.b.map((j, m) => [j, m] as const));
    const pairs = stretch.a.flatMap((i, n): Pair[] => (how[i] ? [[n, places.get(ofA[i]) as number]] : []));
    return gapsIn(pairs, stretch)
      .map(gap => ({ a: stretch.a.slice(...gap.a).filter(i => ofA[i] === NONE), b: stretch.b.slice(...gap.b).filter(j => ofB[j] === NONE) }))
      .filter(hunk => hunk.a.length || hunk.b.length);
  });

/**
 * Parts a hunk that something was taken out of the middle of: what is left on one side no longer stands against what is on
 * the other. Beside a redaction it stays whole, because all of it may be what was redacted.
 */
const inParts = (hunk: Hunk, { words }: Flow): Hunk[] => {
  const [a, b] = [runsOf(hunk.a), runsOf(hunk.b)];
  if ((a.length <= 1 && b.length <= 1) || hunk.a.some(i => isCovered(words[i]))) return [hunk];
  return [...a.map(own => ({ a: own, b: [] })), ...b.map(own => ({ a: [], b: own }))];
};

const spelled = (flow: Flow, places: readonly number[]): string => places.map(place => flow.words[place].key).join('');

const FIGURE = /\p{N}/u;
/** From so many letters on a word is parted at the end of a row wherever that comes, without a mark. */
const TOO_LONG = 12;

/**
 * Whether what is spelled the same on both sides has a space beside a figure on one of them. "1 1/2" is not "11/2", while
 * with letters it is a matter of how the file was written. The end of a row may be a space or none, as in an address that
 * goes on in the next one. Only between two figures it is a space, unless they are of a long number.
 */
const isOtherFigure = (a: Flow, b: Flow, hunk: Hunk): boolean => {
  const text = spelled(a, hunk.a);
  /** Where the words begin, and whether that is after a space. At the end of a row it may not be known: then it is null. */
  const beginsIn = ({ words, pages }: Flow, places: readonly number[]): Map<number, boolean | null> => {
    const begins = new Map<number, boolean | null>();
    let at = 0;
    for (const [n, place] of places.entries()) {
      const [before, word] = [words[places[n - 1]], words[place]];
      const isInNumber = FIGURE.test(text.charAt(at - 1)) && FIGURE.test(text.charAt(at)) && before.key.length + word.key.length < TOO_LONG;
      const isInRow = n > 0 && before.row === word.row && pages[places[n - 1]] === pages[place];
      if (n) begins.set(at, isInRow || isInNumber ? word.spaced : null);
      at += word.key.length;
    }
    return begins;
  };
  const [own, other] = [beginsIn(a, hunk.a), beginsIn(b, hunk.b)];
  const isOther = (at: number): boolean => {
    const [one, two] = [own, other].map(begins => (begins.has(at) ? begins.get(at) : false));
    return one !== null && two !== null && one !== two && FIGURE.test(text.slice(at - 1, at + 1));
  };
  return [...own.keys(), ...other.keys()].some(isOther);
};

/** The same words with a space more or less between a figure and the mark beside it, as in "30%" and "30 %". */
const spacedIn = ({ a, b, ofA }: Work): Hunk[] => {
  const spaced: Hunk[] = [];
  for (let i = 1; i < a.words.length; i += 1) {
    const [h, j] = [ofA[i - 1], ofA[i]];
    if (h < 0 || j !== h + 1 || a.words[i].spaced === b.words[j].spaced) continue;
    if (a.words[i - 1].row !== a.words[i].row || b.words[h].row !== b.words[j].row || a.pages[i - 1] !== a.pages[i] || b.pages[h] !== b.pages[j]) continue;
    if (!FIGURE.test((a.words[i - 1].key.at(-1) ?? '') + a.words[i].key.charAt(0))) continue;
    const last = spaced.at(-1);
    if (last?.a.at(-1) === i - 1 && last.b.at(-1) === h) {
      last.a.push(i);
      last.b.push(j);
    } else spaced.push({ a: [i - 1, i], b: [h, j] });
  }
  return spaced;
};

/**
 * Finds what the words of two documents have in common and what they have not, over all of their pages together: when a
 * paragraph is put in on the first page, the last rows of every page go over to the next, and nothing else has changed.
 */
export function* findText(pagesOfA: readonly PageRead[], pagesOfB: readonly PageRead[], pairs: readonly PagePair[]): Generator<void, TextFound> {
  const known = new Names();
  const namesOf = (words: readonly Word[]): number[] => words.map(word => known.of(word));
  for (const { words } of [...pagesOfA, ...pagesOfB]) namesOf(words);
  yield;
  /** The pages with their columns read one after the other, and their parted words whole. */
  function* put(pages: readonly PageRead[], others: readonly PageRead[]): Generator<void, PageRead[]> {
    const ready: PageRead[] = [];
    for (const page of yield* inColumns(pages, others)) {
      ready.push({ ...page, words: mended(page.words, known) });
      yield;
    }
    return ready;
  }
  const [ownPages, otherPages] = [yield* put(pagesOfA, pagesOfB), yield* put(pagesOfB, pagesOfA)];
  const edges = yield* edgesOf(ownPages, otherPages, pairs);
  const [left, right] = [laidOf(ownPages, edges.a), laidOf(otherPages, edges.b)];
  const [a, b] = [left.flow, right.flow];
  const work: Work = {
    a,
    b,
    names: { a: namesOf(a.words), b: namesOf(b.words) },
    ofA: new Int32Array(a.words.length).fill(NONE),
    ofB: new Int32Array(b.words.length).fill(NONE),
    how: new Uint8Array(a.words.length),
    stretches: [],
    hunks: [],
    moves: [],
    spaced: [],
  };
  const { names, ofA, ofB, how, stretches } = work;
  yield;

  let open: Stretch = { a: [], b: [] };
  for (const pair of pairs) {
    const [own, other] = [pair.a === null ? [] : left.text[pair.a], pair.b === null ? [] : right.text[pair.b]];
    const isSame = own.length > 0 && own.length === other.length && own.every((i, n) => names.a[i] === names.b[other[n]]);
    if (isSame) {
      for (const [n, i] of own.entries()) [ofA[i], ofB[other[n]], how[i]] = [other[n], i, pair.moved ? ON_MOVED_PAGE : ON_SAME_PAGE];
      // What was moved lies elsewhere in the one, so the text around it goes on over it.
      if (!pair.moved) {
        stretches.push(open);
        open = { a: [], b: [] };
      }
    } else if (pair.moved) stretches.push({ a: own, b: other, isMoved: true });
    else {
      for (const i of own) open.a.push(i);
      for (const j of other) open.b.push(j);
    }
    // Where the text runs on to one page more, that page has the head and the foot of the others. Nobody would call that a change.
    if (pair.a !== null && edges.known.a.has(pair.a)) for (const i of left.edge[pair.a]) ofA[i] = ELSEWISE;
    else if (pair.b !== null && edges.known.b.has(pair.b)) for (const j of right.edge[pair.b]) ofB[j] = ELSEWISE;
    else stretches.push({ a: pair.a === null ? [] : left.edge[pair.a], b: pair.b === null ? [] : right.edge[pair.b], ...(pair.moved && { isMoved: true }) });
  }
  stretches.push(open);
  for (const stretch of stretches) yield* matchStretch(work, known, stretch);

  yield* findStill(work, hunksOf(work), pairs, ownPages, otherPages);
  yield;
  for (const hunk of hunksOf(work)) {
    // How a hidden word is parted is of no matter: it is not told in any case.
    if (!hunk.a.length || hunk.a.some(i => isCovered(a.words[i])) || spelled(a, hunk.a) !== spelled(b, hunk.b) || isOtherFigure(a, b, hunk)) continue;
    for (const i of hunk.a) ofA[i] = ELSEWISE;
    for (const j of hunk.b) ofB[j] = ELSEWISE;
  }
  yield;
  const { moves, inside } = yield* findMoves(work);
  const isInside = { a: new Set(inside.flatMap(hunk => hunk.a)), b: new Set(inside.flatMap(hunk => hunk.b)) };
  const rest = hunksOf(work).flatMap(hunk => inParts({ a: hunk.a.filter(i => !isInside.a.has(i)), b: hunk.b.filter(j => !isInside.b.has(j)) }, a));
  yield;
  return { a, b, ofA, ofB, moves, hunks: [...rest, ...inside].filter(hunk => hunk.a.length || hunk.b.length), spaced: spacedIn(work), isSure: sureIn(work) };
}
