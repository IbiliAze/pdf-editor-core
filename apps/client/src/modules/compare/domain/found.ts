////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { PagePair } from './pairing';
import type { Flow, Told } from './quote';
import { Shifts } from './shifts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Words that one of the two has and the other has not in that place, by their places in the documents. */
export interface Hunk {
  a: number[];
  b: number[];
}

/** The same words in another place among the others. */
export interface Move {
  a: number[];
  b: number[];
}

export interface TextFound<F extends Flow = Flow> {
  a: F;
  b: F;
  /** For each word of the one its other, `NONE`, or `ELSEWISE` when the same is written there in other parts. */
  ofA: Int32Array;
  ofB: Int32Array;
  hunks: Hunk[];
  moves: Move[];
  /** The same words, with a space beside a figure that only one of the two has. */
  spaced: Hunk[];
  /** Whether a word of `a` was given to its other for certain, and not perhaps because a little word happened to be there as well. */
  isSure: Uint8Array;
}
/** The same when all of it may be quoted. */
export type ToldFound = TextFound<Told>;

export const NONE = -1;
export const ELSEWISE = -2;

/** One part of the documents that is read in one go on both sides, by the places of its words. */
export interface Stretch {
  a: number[];
  b: number[];
  /** It is a page that is in another place among the others. */
  isMoved?: true;
}

/** How a word of `a` came to its other: in the order of the text, on a page that has not changed, or on one that was moved. */
export const [APART, IN_ORDER, ON_SAME_PAGE, ON_MOVED_PAGE] = [0, 1, 2, 3];

/** What is known while the words are compared. */
export interface Work extends Omit<TextFound, 'isSure'> {
  /** Which word each of them is: the same number for the same, also when it is hidden. */
  names: { a: readonly number[]; b: readonly number[] };
  how: Uint8Array;
  stretches: Stretch[];
}

export const range = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => from + i);

/** Cuts places where one does not follow the one before. */
export const runsOf = (places: readonly number[]): number[][] => {
  const runs: number[][] = [];
  for (const place of places) {
    if (runs.at(-1)?.at(-1) === place - 1) runs[runs.length - 1].push(place);
    else runs.push([place]);
  }
  return runs;
};

/** How the words of each page have moved that are on both, by the page of `a`. */
export const shiftsOf = ({ a, b, ofA }: Pick<TextFound, 'a' | 'b' | 'ofA'>, pairs: readonly PagePair[]): Map<number, Shifts> => {
  const others = new Map(pairs.flatMap(pair => (pair.a === null || pair.b === null ? [] : [[pair.a, pair.b] as const])));
  const moved = new Map<number, [Rect, Rect][]>([...others.keys()].map(page => [page, []]));
  for (const [i, j] of ofA.entries())
    if (j >= 0 && others.get(a.pages[i]) === b.pages[j]) moved.get(a.pages[i])?.push([a.words[i].boxes[0], b.words[j].boxes[0]]);
  return new Map([...moved].map(([page, own]) => [page, Shifts.between(own)]));
};

/** The words that both have, in the order that they have in both. */
export const inOrder = ({ ofA, how }: Work): [number, number][] => {
  const pairs: [number, number][] = [];
  for (const [i, j] of ofA.entries()) if (how[i] === IN_ORDER || how[i] === ON_SAME_PAGE) pairs.push([i, j]);
  return pairs;
};

/** How many of these pairs are before this place on one of the sides. */
export const countBefore = (pairs: readonly (readonly [number, number])[], side: 0 | 1, place: number): number => {
  let [low, high] = [0, pairs.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (pairs[middle][side] < place) low = middle + 1;
    else high = middle;
  }
  return low;
};
