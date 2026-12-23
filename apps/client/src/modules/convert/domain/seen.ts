////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cornersOf, framePoint, isCovered, type Line, type Rect, type Span } from '../../document/domain';
import type { HiddenArea, Words } from '../../workspace/application/contracts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { upright, type Piece } from './piece';
////////////////////////////////////////////////////////////////////////////////////////??

/** What lies over a page, and the part of the page that is shown. */
export interface Covering {
  areas: readonly HiddenArea[];
  window: Rect;
}

/** Ink in a frame that `angle` turns into place. */
interface Ink {
  left: number;
  right: number;
  top: number;
  bottom: number;
  angle: number;
  size: number;
}

/** Of the height of a capital. */
const CAPITAL = 0.72;
/**
 * How far a letter may reach under something and still be seen: a part of the size of its type, and no more than a part of
 * itself. What was made to cover the word beside it comes that near.
 */
const TOUCHED = { across: 0.08, ofItself: 0.3, down: 0.1 };

/** Whether any of it that matters is under one of these. */
const isUnder = ({ left, right, top, bottom, angle, size }: Ink, areas: readonly HiddenArea[]): boolean =>
  isCovered(cornersOf({ x: left, y: top, w: right - left, h: bottom - top }, angle), areas, ({ w }) => ({
    across: Math.min(TOUCHED.across * size, TOUCHED.ofItself * w),
    down: TOUCHED.down * size,
  }));

/** Whether its middle is in the part of the page that is shown. */
const isInside = ({ left, right, top, bottom, angle }: Ink, { x, y, w, h }: Rect): boolean => {
  const middle = framePoint({ angle }, (left + right) / 2, (top + bottom) / 2);
  return middle.x >= x && middle.x <= x + w && middle.y >= y && middle.y <= y + h;
};

const isSeen = (ink: Ink, { areas, window }: Covering): boolean => isInside(ink, window) && !isUnder(ink, areas);

const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
export const runsLeft = (text: string): boolean => RIGHT_TO_LEFT.test(text);

/** The words of a piece of text whose letters have places, without the letters that cannot be seen. `before` is what the piece before it says. */
const wordsOf = ({ str, edges = [], off, extent }: Span, before: string, line: Line, covering: Covering): Piece[] => {
  const height = extent.bottom - extent.top;
  // Of the type itself, without the room for accents and tails.
  const [size, baseline] = [height / 1.2, extent.bottom - height * 0.2];
  /** What is written from right to left is kept in one, because its words are told in the order they are read. */
  const isWhole = runsLeft(str);
  const words: Piece[] = [];
  let word = null as Piece | null;
  // The space between two words may be at the end of the piece before.
  let spaced = /\s$/.test(before);
  const end = (): void => {
    if (word) words.push({ ...word, text: word.text.trim() });
    word = null;
  };
  for (const [i, [a, b]] of edges.entries()) {
    const [left, right] = [Math.min(a, b), Math.max(a, b)];
    const isSpace = !str[i].trim();
    const isHidden = !isSpace && (off?.[i] || !isSeen({ left, right, top: baseline - CAPITAL * size, bottom: baseline, angle: line.angle, size }, covering));
    if (isHidden || (isSpace && !(isWhole && word))) {
      end();
      // What stood on both sides of something hidden is not one word either.
      spaced = true;
    } else if (word) {
      const from: number = Math.min(word.x, left);
      word = { ...word, text: word.text + str[i], x: from, width: Math.max(word.x + word.width, right) - from };
    } else {
      // On the line's baseline and not its own, so that a raised figure is still in its row.
      word = {
        text: str[i],
        x: left,
        width: right - left,
        baseline: line.baseline,
        size: line.fontHeight,
        bold: line.font.bold,
        angle: upright(line.angle),
        spaced,
      };
      spaced = false;
    }
  }
  end();
  return words;
};

/**
 * What can be seen of a line of the page. A piece of text that does not tell where its letters are goes as a whole when
 * something lies over part of it: an estimate would be off by a letter now and then, and that is one too many.
 */
export const seenOfLine = (line: Line, covering: Covering): Piece[] =>
  line.spans.flatMap((span, i) => {
    const before = line.spans[i - 1]?.str ?? '';
    if (span.edges?.length === span.str.length) return wordsOf(span, before, line, covering);
    const { extent } = span;
    const size = (extent.bottom - extent.top) / 1.2;
    const ink = {
      left: span.x,
      right: Math.max(extent.right, span.x + span.width),
      top: line.baseline - CAPITAL * size,
      bottom: line.baseline,
      angle: line.angle,
      size,
    };
    if (!span.str.trim() || span.off?.includes(true) || !isSeen(ink, covering)) return [];
    const { baseline, font, fontHeight, angle } = line;
    const spaced = /^\s/.test(span.str) || /\s$/.test(before);
    return [{ text: span.str.trim(), x: span.x, width: span.width, baseline, size: fontHeight, bold: font.bold, angle: upright(angle), spaced }];
  });

/** What can be seen of a row that somebody added. It is all there or not at all. */
export const seenOfWords = ({ text, x, width, baseline, size, bold = false, angle = 0, within }: Words, covering: Covering): Piece[] => {
  const row: Ink = { left: x, right: x + width, top: baseline - CAPITAL * size, bottom: baseline, angle, size };
  const box = within && { left: within.x, right: within.x + within.w, top: within.y, bottom: within.y + within.h, angle, size };
  if (!isSeen(row, covering) || (box && isUnder(box, covering.areas))) return [];
  return [{ text: text.trim(), x, width, baseline, size, bold, angle: upright(angle), spaced: true }];
};
