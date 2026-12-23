////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, measureText, type FormField, type FormValue, type Line, type Rect, type Span } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answerIn, matchInField } from './answers';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Match } from '../domain/match';
////////////////////////////////////////////////////////////////////////////////////////??

export interface FindOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch);

/** In lower case, and of the same length: a letter that would become two, as İ does, stays, so that every place still counts. The sigma at the end of a word is the one inside it. */
const folded = (text: string): string =>
  [...text]
    .map(letter => {
      const lower = letter.toLowerCase();
      if (lower === 'ς') return 'σ';
      return lower.length === letter.length ? lower : letter;
    })
    .join('');

/** Where in a text the words stand, one place after the other. */
const placesIn = (text: string, query: string, { caseSensitive = false, wholeWord = false }: FindOptions): { start: number; end: number }[] => {
  const as = (words: string): string => (caseSensitive ? words : folded(words));
  const [needle, haystack] = [as(query), as(text)];
  const places: { start: number; end: number }[] = [];
  if (!needle) return places;
  for (let start = haystack.indexOf(needle); start >= 0; start = haystack.indexOf(needle, start + needle.length)) {
    const end = start + needle.length;
    if (!wholeWord || !(isWordChar(text[start - 1]) || isWordChar(text[end]))) places.push({ start, end });
  }
  return places;
};

/** Whether all the letters between these ends of a run are on a layer of the file that is off. */
const isOnHiddenLayer = ({ spans }: Line, start: number, end: number): boolean =>
  spans
    .flatMap(({ str, off }) => str.split('').map((letter, i) => !letter.trim() || !!off?.[i]))
    .slice(start, end)
    .every(Boolean);

/** Find every occurrence of `query` in a page's runs. */
export const findInLines = (lines: readonly Line[], query: string, options: FindOptions = {}): Match[] =>
  lines.flatMap(line =>
    placesIn(line.text, query, options).map(({ start, end }) => ({
      pageId: line.pageId,
      lineId: line.id,
      start,
      end,
      ...boxesForRange(line, start, end),
      angle: line.angle,
      text: line.text.slice(start, end),
      ...(isOnHiddenLayer(line, start, end) && { isHidden: true }),
    })),
  );

/** The fields of a form that have the words in their answer. Each is told once: where in it the words are is not known. */
export const findInFields = (fields: readonly FormField[], answers: Readonly<Record<string, FormValue>>, query: string, options: FindOptions = {}): Match[] =>
  fields.flatMap(field => {
    const text = answerIn(field, answers);
    const [first] = placesIn(text, query, options);
    return first ? [matchInField(field, text, first.start, first.end)] : [];
  });

interface Extent {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A box in a run's own frame, as it lies on the page. */
const boxOf = (line: Line, { left, right, top, bottom }: Extent): Rect => {
  if (!line.angle) return { x: left, y: top, w: Math.max(2, right - left), h: bottom - top };

  // Angled runs need the four corners projected before a box can be drawn.
  const pts = [left, right].flatMap(u => [framePoint(line, u, top), framePoint(line, u, bottom)]);
  const xs = pts.map(p => p.x);
  const ys = pts.map(p => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(2, Math.max(...xs) - Math.min(...xs)),
    h: Math.max(2, Math.max(...ys) - Math.min(...ys)),
  };
};

/** Where a letter's own edges are not known: the widths of the font that stands in, stretched to the length of the piece. */
const estimated = ({ str, x, width }: Span, line: Line, upTo: number): number => {
  const widthOf = (text: string): number => measureText(text, line.fontHeight, line.font);
  return x + (widthOf(str.slice(0, upTo)) * width) / (widthOf(str) || 1);
};

/**
 * How far the ink of a letter may reach past where its font says it ends, as the tail of a slanted j does and the ring of
 * an Å: a part of the height of its piece of text, which is 1.2 times that of the type or more. To the sides it is about
 * as wide as a space, so that the word beside it stays whole.
 */
const OVERHANG = { side: 0.21, top: 0.1, bottom: 0.04 };

/** What a piece of text has to be covered with, for the letters between these ends of it. */
const covering = ({ extent: { top, bottom } }: Span, left: number, right: number): Extent => {
  const height = bottom - top;
  return {
    left: left - OVERHANG.side * height,
    right: right + OVERHANG.side * height,
    top: top - OVERHANG.top * height,
    bottom: bottom + OVERHANG.bottom * height,
  };
};

/**
 * Around a range of a run's characters: `rect` to show it by, and `cover` to remove it by. A piece of text that does not
 * tell where its letters are is covered from end to end. An estimate would be off by a letter now and then, and one letter
 * of what somebody removes is one too many.
 */
export function boxesForRange(line: Line, start: number, end: number): { rect: Rect; cover: Rect } {
  const shown: number[] = [];
  const covered: Extent[] = [];
  let at = 0;
  for (const span of line.spans) {
    const [from, to] = [Math.max(start - at, 0), Math.min(end - at, span.str.length)];
    at += span.str.length;
    if (from >= to) continue;
    const letters = span.edges?.slice(from, to).flat();
    shown.push(...(letters ?? [estimated(span, line, from), estimated(span, line, to)]));
    const [left, right] = letters ? [Math.min(...letters), Math.max(...letters)] : [span.x, span.extent.right];
    covered.push(covering(span, left, right));
  }
  return {
    rect: boxOf(line, { left: Math.min(...shown), right: Math.max(...shown), top: line.top, bottom: line.top + line.height }),
    cover: boxOf(line, {
      left: Math.min(...covered.map(({ left }) => left)),
      right: Math.max(...covered.map(({ right }) => right)),
      top: Math.min(...covered.map(({ top }) => top)),
      bottom: Math.max(...covered.map(({ bottom }) => bottom)),
    }),
  };
}
