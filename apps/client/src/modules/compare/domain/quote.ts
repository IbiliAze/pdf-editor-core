//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { COVERED, COVERED_TEXT } from './hidden';
import { isCovered, isWordy, lettersIn, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** The words of a document one after the other, each with the page it is on. */
export interface Flow {
  words: readonly Word[];
  pages: readonly number[];
  /** From here on the words are those at the heads and the feet of the pages, behind all of the text. */
  edge: number;
}

declare const told: unique symbol;
/**
 * A document that may be quoted. Whatever makes a text of words takes one of these, and `asTold` alone makes one: there is
 * no letter left in it of what is redacted.
 */
export interface Told extends Flow {
  readonly [told]: true;
}

/** Takes out of a document what is hidden in it. */
export const asTold = (flow: Flow, isHidden: (place: number) => boolean): Told => {
  const words = flow.words.map((word, place): Word => {
    if (!isCovered(word) && !isHidden(place)) return word;
    const { spaced, boxes, row, cell, size } = word;
    return { text: COVERED_TEXT, key: COVERED, spaced, boxes, row, cell, size };
  });
  return { ...flow, words } as unknown as Told;
};

/** What is quoted of a long change: so many words from its beginning, and so many from its end. */
const LONGEST = 60;
const KEPT = [36, 14] as const;

/** Of what is redacted it is not said how many words it has. */
const joined = (words: readonly Word[]): string =>
  words
    .filter((word, i) => !isCovered(word) || !words[i - 1] || !isCovered(words[i - 1]))
    .map(({ text, spaced }, i) => (i && spaced ? ' ' : '') + text)
    .join('');

/** Words as they are quoted. What was left out between two that do not follow each other is shown as dots. */
export const quoted = ({ words }: Told, places: readonly number[]): string => {
  const parts: number[][] = [];
  for (const place of places) {
    if (parts.at(-1)?.at(-1) === place - 1) parts[parts.length - 1].push(place);
    else parts.push([place]);
  }
  const whole = parts.map(part => joined(part.map(place => words[place]))).join(' … ');
  const all = whole.split(' ');
  return all.length > LONGEST ? `${all.slice(0, KEPT[0]).join(' ')} … ${all.slice(0 - KEPT[1]).join(' ')}` : whole;
};

/** Whether the row of a word has wide gaps in it, as one of a table has. */
const isInCells = ({ words, pages }: Flow, i: number): boolean => {
  const isElsewhere = (way: 1 | -1): boolean => {
    for (let at = i + way; words[at]?.row === words[i].row && pages[at] === pages[i]; at += way) if (words[at].cell !== words[i].cell) return true;
    return false;
  };
  return isElsewhere(-1) || isElsewhere(1);
};

/** Whether two words belong to one text: no more is between them than the end of a row, and no other cell of a table begins. */
export const isOneText = (flow: Flow, i: number, j: number): boolean => {
  const [word, next] = [flow.words[i], flow.words[j]];
  if (!word || !next || flow.pages[i] !== flow.pages[j] || i < flow.edge !== j < flow.edge) return false;
  return word.row === next.row ? word.cell === next.cell : !isInCells(flow, i) || !isInCells(flow, j);
};
const goesOn = (flow: Flow, i: number): boolean => isOneText(flow, i, i + 1);
/** Whether nothing at all is between them. */
const isGlued = (flow: Flow, i: number): boolean => goesOn(flow, i) && !flow.words[i + 1].spaced && flow.words[i].row === flow.words[i + 1].row;

const range = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/**
 * Takes a change of a single letter or mark up to the whole of what is written there: “(a)” became “(b)”, and “days,”
 * became “days.”.
 */
export const whole = (flow: Flow, places: readonly number[]): number[] => {
  if (!places.length) return [];
  const own = places.map(place => flow.words[place]);
  if (own.some(isWordy) && lettersIn(own) > 1) return [...places];
  let [from, to] = [places[0], places[places.length - 1]];
  while (isGlued(flow, from - 1)) from -= 1;
  while (isGlued(flow, to)) to += 1;
  return [...new Set([...range(from, places[0]), ...places, ...range(places[places.length - 1] + 1, to + 1)])];
};

/** The word that follows, or else the one before, when they read as one: a number by itself does not say what it counts. */
export const neighbour = (flow: Flow, places: readonly number[]): 1 | -1 | 0 => {
  const [from, to] = [places[0], places[places.length - 1]];
  if (goesOn(flow, to) && flow.words[to + 1].spaced && isWordy(flow.words[to + 1])) return 1;
  if (from > 0 && goesOn(flow, from - 1) && flow.words[from].spaced && isWordy(flow.words[from - 1])) return -1;
  return 0;
};

/** The words with a few before and after them. */
export const amid = (flow: Flow, places: readonly number[], around = 2): number[] => {
  let [from, to] = [places[0], places[places.length - 1]];
  for (let n = 0; n < around && from > 0 && goesOn(flow, from - 1); from -= 1) if (isWordy(flow.words[from - 1])) n += 1;
  for (let n = 0; n < around && goesOn(flow, to); to += 1) if (isWordy(flow.words[to + 1])) n += 1;
  return range(from, to + 1);
};

/** What a row of a table begins with, to tell by which row a figure is in. Nothing when the words are its beginning. */
export const rowName = (flow: Told, place: number): string => {
  const { row, cell } = flow.words[place];
  let first = place;
  while (first > 0 && flow.pages[first - 1] === flow.pages[place] && flow.words[first - 1].row === row) first -= 1;
  if (flow.words[first].cell === cell) return '';
  const name = range(first, place).filter(at => flow.words[at].cell === flow.words[first].cell);
  return quoted(flow, name.slice(0, 6));
};
