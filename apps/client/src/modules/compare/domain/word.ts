////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point, Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { COVERED, COVERED_TEXT, type Hidden } from './hidden';
////////////////////////////////////////////////////////////////////////////////////////??

/** A letter where it is drawn on a page that is shown, from its left end to its right one on the baseline. */
export interface Letter {
  text: string;
  from: Point;
  to: Point;
  /** Of the type. */
  size: number;
  /** In degrees, clockwise, from 0 to 359. */
  angle: number;
  /** Whether it lies under a redaction. The words that it is in are matched with those of the other document, and never told. */
  isHidden?: true;
}

/** The least that is compared: a word, a number, a mark beside one, or one letter of a script that is written without spaces. */
export interface Word {
  /** What is quoted of it. Of one that is hidden that is only that it is redacted. */
  text: string;
  /** What it is compared by, and `COVERED` for one that is hidden. */
  key: string;
  /** What a hidden one is compared by. Without it nothing is known of what is redacted there, as under a redaction over a picture. */
  hidden?: Hidden;
  /** Whether a space or a new row is before it. */
  spaced: boolean;
  /** Where it is on its page. Two places when it was parted at the end of a row. */
  boxes: Rect[];
  /** Which row of its page it is in, counted as the page is read, and which part of that row: a wide gap begins another one. */
  row: number;
  cell: number;
  size: number;
  /** Whether it runs up or down its page, so that it is as long as its box is high. */
  isTurned?: true;
}

/** What was read off one page. */
export interface PageRead {
  width: number;
  height: number;
  words: Word[];
  /** What most of its words are turned by. */
  angle: number;
  /** Whether it has text, but in a font that does not say what its letters are. */
  isGarbled: boolean;
  /** Where somebody redacted something in the open document. */
  redactions: readonly Rect[];
}

/** What stands for the letters that a font gives other codes: ligatures, and the shapes of Arabic and Hebrew. */
const SHAPES = /[\uFB00-\uFDFF\uFE70-\uFEFC]/g;
/** What nobody sees: soft hyphens, joiners, and the marks that say which way text runs. */
const UNSEEN = /[\u00AD\u034F\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/g;
/** The two hyphens that look like the one on a keyboard. */
const HYPHENS = /[\u2010\u2011]/g;
/** Vowels and the like over and under the letters of Hebrew and Arabic. A file has them now before their letter and now after it. */
const POINTS = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u064B-\u065F\u0670]/g;

/**
 * What a word is compared by: only what depends on the program that wrote the file is taken out of it. What can be seen
 * stays, such as a raised figure, or a quotation mark of another kind.
 */
export const keyOf = (text: string): string =>
  text
    .replace(SHAPES, shape => shape.normalize('NFKC'))
    .replace(UNSEEN, '')
    .replace(HYPHENS, '-')
    .normalize('NFC')
    .replace(POINTS, '');

const NO_LETTER = /[\p{Cc}\p{Cn}\p{Co}\uFFFD]/u;
/** What a font calls nothing: where it says so of a few letters among others those are its spaces, and else it does not know them. */
export const NOTHING = '\uFDD0';
/** Whether it holds something that stands for no letter. A dot of a list is often such a thing, so one by itself says nothing. */
export const isGarbled = (text: string): boolean => NO_LETTER.test(text);

/** What is quoted of a word. The shapes that a font has for the letters of Arabic are read out one by one, so they are put back into letters. */
export const textOf = (text: string): string => (text === COVERED ? COVERED_TEXT : text.replace(SHAPES, shape => shape.normalize('NFKC')));

export const lettersIn = (words: readonly Pick<Word, 'key' | 'hidden'>[]): number =>
  words.reduce((sum, { key, hidden }) => sum + (hidden?.letters ?? key.length), 0);
export const isCovered = ({ key }: Pick<Word, 'key'>): boolean => key === COVERED;
/** The hidden words, as many of them together as follow each other. */
export const coveredRuns = (words: readonly Word[]): Word[][] => {
  const runs: Word[][] = [];
  for (const [i, word] of words.entries()) {
    if (!isCovered(word)) continue;
    if (i && isCovered(words[i - 1])) runs[runs.length - 1].push(word);
    else runs.push([word]);
  }
  return runs;
};
/** How far type reaches over and under its baseline, in parts of its size. The box of a word is as high as both together. */
export const ABOVE = 0.86;
export const BELOW = 0.24;
/** Of a word that was parted at the end of a row the second of its three boxes is that of the hyphen. */
export const isHyphen = ({ boxes }: Pick<Word, 'boxes'>, n: number): boolean => boxes.length > 1 && n === 1;
/** Whether there is a letter or a figure in it. */
export const isWordy = ({ key }: Pick<Word, 'key'>): boolean => /[\p{L}\p{N}]/u.test(key);
