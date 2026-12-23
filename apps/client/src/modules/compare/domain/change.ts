////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** Part of a page, by the page's place in its document. */
export interface Place {
  page: number;
  boxes: Rect[];
}

/** What one of the two documents has at a change. */
export interface Part {
  text: string;
  places: Place[];
}

/**
 * - `words`: other words, or words that only one of them has
 * - `moved`: the same words in another place in the order they are read
 * - `shifted`: the same words, further to one side of their row, as a figure in another column of a table
 * - `look`: the same words in another colour, type or size, or crossed out
 * - `type`: a page whose words nearly all are in another type or size
 * - `picture`: something that is not words
 * - `redacted`: redacted in the open document, so that nothing is said of what is there
 * - `numbers`: the printed page numbers, where pages were put in or taken out before them
 * - `page`, `page-moved`, `size`, `turned`: a page as a whole
 */
export type ChangeKind = 'words' | 'moved' | 'shifted' | 'look' | 'type' | 'picture' | 'redacted' | 'numbers' | 'page' | 'page-moved' | 'size' | 'turned';

/** Whether the same on page after page is one change. Each word that was moved, and each page, is one by itself. */
export const isOnMany = (kind: ChangeKind): boolean => ['words', 'look', 'type', 'picture', 'size', 'turned'].includes(kind);

/** `lined` is a line through it or under it that only the open document has, and `unlined` one that only the other file has. */
export type Look = 'colour' | 'ground' | 'drawn' | 'size' | 'lined' | 'unlined';

/**
 * Something that differs. `a` is the open document and `b` the other file. Which of them is the earlier one is for whoever
 * reads it to say, and changes nothing here.
 */
export interface Change {
  id: string;
  kind: ChangeKind;
  /** The pair of pages it is listed with. */
  row: number;
  a: Part | null;
  b: Part | null;
  /** The words that it stands among. */
  around?: string;
  /** What the row of a table begins with that it is in. */
  line?: string;
  /** Where on its page something is that has no words to tell it by. */
  spot?: string;
  /** The page was compared as a picture only, so that what looks different on it may well be its words. */
  isAsPicture?: true;
  /** How far, when it is about a direction: from the one to the other to the right, or clockwise. */
  by?: number;
  /** It was moved from one page to another, and not only within its page. */
  isElsewhere?: true;
  /** What looks otherwise on words that are the same. */
  how?: Look;
  /** Which words it is about, by their places in the two documents. */
  words?: { a: readonly number[]; b: readonly number[] };
}

/**
 * Something to know of a pair of pages that is no change: that they could not be compared, or not in full.
 * - `no-text`: a page without text that can be read, so that the two were compared as pictures only
 * - `garbled`: the same, because the font does not say what its letters are
 * - `unlike`: pictures that differ nearly everywhere, so that no single places are told
 * - `undrawn`: a page that could not be drawn, so that only its words were compared
 * - `run-on`: a page without another beside it, whose text the other document has as well. What is drawn on it besides has
 *   nothing that it could be compared with, which is said when there is something
 */
export interface Note {
  row: number;
  kind: 'no-text' | 'garbled' | 'unlike' | 'undrawn' | 'run-on';
  /** Which of the two it is about, when it is not both. */
  side: 'a' | 'b' | null;
  isDrawnOn?: true;
}
