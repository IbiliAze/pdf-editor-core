//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Piece } from './piece';
import { gapBetween, type Row } from './rows';
import type { Rules } from './rules';
////////////////////////////////////////////////////////////////////////////////////////??

/** What stands before an item of a list. */
export interface Marker {
  /** As it is written, such as `•`, `3.` or `(b)`. */
  text: string;
  x: number;
  /** Its number in the list, and the way it is written. Not there for a dot. */
  number?: { value: number; style: string };
  /** A box to tick, and whether it is. */
  ticked?: boolean;
}

/** The dots there are, with those that Word takes from its fonts of signs. */
const DOT = /^[•·∙●○◦‣⁃▪▫■□◆◇❖➢➤✓✔\uF0B7\uF0A7\uF0D8\uF076\uF0FC]$/;
const DASH = /^[-–—*]$/;
const TICK = /^\[([ x]?)\]$/;
const NUMBER = /^(\(?)(?:(\d{1,3})|([ivxl]{1,6})|([a-z]))([.)])$/i;
const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 };

const roman = (text: string): number => {
  const values = [...text.toLowerCase()].map(letter => ROMAN[letter]);
  return values.reduce((sum, value, i) => sum + (value < (values[i + 1] ?? 0) ? -value : value), 0);
};
const letter = (text: string): number => text.toLowerCase().charCodeAt(0) - 96;

/** Every number that this may be: `i.` is the first of one list and the ninth of another. */
export const numbersIn = (text: string): { value: number; style: string }[] => {
  if (/^\d{1,3}$/.test(text)) return [{ value: Number(text), style: '1' }];
  const [, open, digits, numeral, single, close] = NUMBER.exec(text) ?? [];
  if (!close) return [];
  const style = (kind: string): string => open + kind + close;
  if (digits) return [{ value: Number(digits), style: style('1') }];
  const isUpper = text !== text.toLowerCase();
  const letters = single ?? (numeral.length === 1 ? numeral : null);
  return [
    ...(letters ? [{ value: letter(letters), style: style(isUpper ? 'A' : 'a') }] : []),
    ...(numeral ? [{ value: roman(numeral), style: style(isUpper ? 'I' : 'i') }] : []),
  ];
};

/** A dot that was drawn left of a row and not written in it. */
export const drawnDot = ({ dots }: Rules, { baseline, size, pieces: [first] }: Row): Piece[] => {
  const dot = dots.find(({ x, y }) => x < first.x && x > first.x - 3 * size && y < baseline && y > baseline - 0.7 * size);
  return dot ? [{ ...first, text: '•', x: dot.x, width: 0, spaced: true }] : [];
};

/** The marker that a row begins with, when there is something after it. A number is one only in a list, which the row alone does not tell. */
export const markerOf = ([first, next]: readonly Piece[]): Marker | null => {
  if (!first || !next) return null;
  const { text, x, size } = first;
  if (DOT.test(text)) return { text, x };
  const ticked = TICK.exec(text);
  if (ticked) return { text, x, ticked: ticked[1] === 'x' };
  if (DASH.test(text) || (text === 'o' && gapBetween(first, next) > 0.5 * size)) return { text, x };
  // A number without a dot is one when it stands well apart from the words.
  if (/^\d{1,3}$/.test(text) && gapBetween(first, next) > 0.8 * size) return { text, x, number: { value: Number(text), style: '1' } };
  const [number] = numbersIn(text);
  return number ? { text, x, number } : null;
};
