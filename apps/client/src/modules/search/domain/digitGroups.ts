//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { BREAK, GAP, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where something was found in a text. */
export interface Place {
  from: number;
  to: number;
}

/** Digits with nothing between them. */
export interface Group extends Place {
  digits: string;
}

export const groupsOf = (text: string): Group[] =>
  [...text.matchAll(/\d+/g)].map(({ 0: digits, index }) => ({ from: index, to: index + digits.length, digits }));

/** What may stand between two groups of one number. A few characters of these, and never more: that is what keeps a search through a long line short. */
const BETWEEN = new RegExp(`^[ .\\-()/${GAP}${BREAK}${SEAM}]{1,4}$`);

/** Whether two groups could be of one number. */
export const isNextTo = (text: string, a: Place, b: Place): boolean => BETWEEN.test(a.to <= b.from ? text.slice(a.to, b.from) : text.slice(b.to, a.from));

/** Several groups that follow each other, taken together. */
export interface Row extends Place {
  first: number;
  count: number;
  digits: string;
}

/** The groups from this one on that could be one number, a group longer each time, for as long as they have no more digits than `most`. */
export function* growing(text: string, groups: readonly Group[], first: number, most: number): Generator<Row> {
  let digits = '';
  for (let last = first; last < groups.length; last += 1) {
    if (digits.length + groups[last].digits.length > most || (last > first && !isNextTo(text, groups[last - 1], groups[last]))) return;
    digits += groups[last].digits;
    yield { first, count: last - first + 1, digits, from: groups[first].from, to: groups[last].to };
  }
}

export const lengthsOf = (groups: readonly Group[], { first, count }: Row): number[] => groups.slice(first, first + count).map(({ digits }) => digits.length);

/** Whether another group of digits stands right beside these, as in a row of a table. */
export const hasNeighbour = (text: string, groups: readonly Group[], { first, count }: Row): boolean => {
  const [before, after] = [groups[first - 1], groups[first + count]];
  return (!!before && isNextTo(text, before, groups[first])) || (!!after && isNextTo(text, groups[first + count - 1], after));
};

/** One digit in each box, as on a form. The numbers of an axis and rows of noughts and ones look the same, and are not meant. */
export const isInBoxes = ({ count, digits }: Row): boolean =>
  count > 8 && count === digits.length && new Set(digits).size > 3 && !'01234567890123456789'.includes(digits);
