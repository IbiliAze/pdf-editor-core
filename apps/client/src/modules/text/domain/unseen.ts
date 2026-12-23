//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Edges, PlacedGlyph } from './letterEdges';
import type { RawItem } from './rawText';
////////////////////////////////////////////////////////////////////////////////////////??

/** The words of a scan lie over its picture as text that is not drawn. What there is to see is the picture. */
export type Unseen = RawItem & { letters: readonly (PlacedGlyph | null)[] };

/** One word of a piece: which letters it has, how far from the piece's origin it lies, and how far over its baseline. */
export interface UnseenWord {
  at: number;
  left: number;
  right: number;
  over: number;
}

interface Placed {
  first: number;
  last: number;
  left: number;
  right: number;
  over: number;
}

/** The widest gap over which one word still follows another, in parts of the height of the type. */
const GAP = 1.5;
/** Two words of a line hardly reach into each other. */
const OVERLAP = 0.5;
/** A step from one word to the next that is steeper than this goes to another line. */
const STEEPEST = 0.25;
/** A lean as small as this moves no end of a word by more than the margin of its cover: a third of a degree. */
const SLIGHT = 0.006;

const angleOf = ({ transform: [a, b] }: RawItem): number => Math.atan2(b, a);
/** Pieces that run the same way, to a degree. */
const wayOf = (item: RawItem): number => Math.round((angleOf(item) * 180) / Math.PI);

/** Where a point is along a direction, and how far to the left of it. */
const seenAlong = (angle: number): ((point: readonly [number, number]) => [along: number, over: number]) => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return ([x, y]) => [x * cos + y * sin, y * cos - x * sin];
};

const wordsAlong = ({ letters }: Unseen, angle: number): Placed[] => {
  const seen = seenAlong(angle);
  const words: Placed[] = [];
  for (const [i, glyph] of letters.entries()) {
    if (!glyph) continue;
    const [[from, over], [to, after]] = [seen(glyph.from), seen(glyph.to)];
    const isNew = !i || !letters[i - 1];
    const word = isNew ? { first: i, last: i, left: Infinity, right: -Infinity, over: 0 } : words[words.length - 1];
    if (isNew) words.push(word);
    word.last = i;
    word.left = Math.min(word.left, from, to);
    word.right = Math.max(word.right, from, to);
    // By the middle of the word, which is where a level one lies on the line that leans.
    word.over += (over + after) / 2;
  }
  return words.map(word => ({ ...word, over: word.over / (word.last - word.first + 1) }));
};

/** How steeply the words climb that follow each other in the same direction: the middle one of all steps, by their length. */
const slopeOf = (items: readonly Unseen[]): number => {
  const steps: { slope: number; length: number }[] = [];
  const words = items.flatMap(item => wordsAlong(item, angleOf(items[0])).map(word => ({ ...word, size: item.fontHeight })));
  for (const [i, { left, right, over, size }] of words.entries()) {
    const before = words[i - 1];
    if (!before) continue;
    // Whichever way they are read. Two that lie over each other are in two lines.
    const apart = Math.max(left - before.right, before.left - right);
    const length = (left + right - before.left - before.right) / 2;
    const slope = (over - before.over) / length;
    if (apart > -OVERLAP * size && apart <= GAP * size && Math.abs(slope) < STEEPEST) steps.push({ slope, length: Math.abs(length) });
  }
  steps.sort((a, b) => a.slope - b.slope);
  const half = steps.reduce((sum, { length }) => sum + length, 0) / 2;
  let before = 0;
  // Two of them, when the half of it lies just between two.
  const middle = steps.filter(({ length }) => {
    const from = before;
    before += length;
    return from <= half && before >= half;
  });
  return middle.reduce((sum, { slope }) => sum + slope, 0) / (middle.length || 1);
};

const turned = ([a, b, c, d]: readonly number[], by: number): number[] => {
  const [cos, sin] = [Math.cos(by), Math.sin(by)];
  return [a * cos - b * sin, a * sin + b * cos, c * cos - d * sin, c * sin + d * cos];
};

/**
 * Puts the words of a scan where their pictures are. Such words are often written level, each a little higher than the one
 * before when the paper leaned, and pdf.js makes one level piece of several, as high as its first. A redaction by that
 * would lie beside the words. So a piece is given the lean of its page, and each word its own height over it. A letter is as
 * wide as its word, because the font that it is written in is not the one in the picture.
 */
export const overTheirPictures = (items: readonly Unseen[]): RawItem[] => {
  const slopes = new Map<number, number>();
  for (const way of new Set(items.map(wayOf))) slopes.set(way, slopeOf(items.filter(item => wayOf(item) === way)));

  return items.map(item => {
    const slope = slopes.get(wayOf(item))!;
    const lean = Math.abs(slope) < SLIGHT ? 0 : Math.atan(slope);
    const angle = angleOf(item) + lean;
    const placed = wordsAlong(item, angle);
    const [start] = seenAlong(angle)([item.transform[4], item.transform[5]]);
    const baseline = placed.reduce((sum, { over }) => sum + over, 0) / placed.length;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];

    const words = placed.map(({ first, left, right, over }): UnseenWord => ({ at: first, left: left - start, right: right - start, over: over - baseline }));
    const wordAt = (i: number): number => placed.findLastIndex(({ first }) => first <= i);
    const edges: Edges = item.letters.map((letter, i) => {
      const [here, next] = [words[wordAt(i)], words[wordAt(i) + 1]];
      if (letter) return [here.left, here.right];
      const from = Math.min(here?.right ?? 0, next?.right ?? Infinity);
      return [from, Math.max(from, here?.left ?? 0, next?.left ?? item.width)];
    });
    const { letters: _, ...rest } = item;
    return {
      ...rest,
      transform: [...turned(item.transform, lean), start * cos - baseline * sin, start * sin + baseline * cos],
      width: Math.max(item.width, ...words.map(({ right }) => right)),
      edges,
      words,
    };
  });
};
