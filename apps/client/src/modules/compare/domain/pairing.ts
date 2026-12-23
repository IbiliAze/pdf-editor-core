//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isCovered, lettersIn, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** Which page stands beside which, by their places in the two documents. One of them is missing where a page has no other. */
export interface PagePair {
  a: number | null;
  b: number | null;
  /** The two are the same page, and it is in another place among the others. */
  moved?: true;
}

/** A page, very small, in grey: as light as its paper is 0. */
export interface Thumb {
  width: number;
  height: number;
  ink: Float32Array;
}

/** What a page is known by among the others. */
export interface PageLook extends Partial<Pick<PageRead, 'redactions' | 'width' | 'height'>> {
  words: readonly Pick<Word, 'key' | 'hidden'>[];
  /** Made only for a page with hardly any words, and for those that may be its other. */
  thumb?: Thumb;
}

/** With fewer letters than this a page is known by how it looks, and not by what it says. */
export const FEW_LETTERS = 40;
/** From this likeness on two pages stand beside each other, and from that on also when they are in another order. */
const ALIKE = 0.2;
const ALIKE_BY_LOOK = 0.55;
const MOVED = 0.6;

export const isScant = ({ words }: PageLook): boolean => lettersIn(words) < FEW_LETTERS;

/** Whether more of it is redacted than not. */
const isMostlyHidden = ({ words, redactions = [], width = 0, height = 0 }: PageLook): boolean => {
  const hidden = lettersIn(words.filter(isCovered));
  return hidden > lettersIn(words) - hidden || redactions.reduce((sum, { w, h }) => sum + w * h, 0) > 0.5 * width * height;
};

/** Every two words that follow each other, with how often they do. */
const pairsIn = (words: PageLook['words']): Map<string, number> => {
  const counts = new Map<string, number>();
  for (let i = 0; i + 1 < words.length; i += 1) {
    if (isCovered(words[i]) || isCovered(words[i + 1])) continue;
    const name = `${words[i].key} ${words[i + 1].key}`;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
};

/** How far two small pictures are the same: 1 when they are, and about 0 when they have nothing to do with each other. */
export const likenessOf = (a: Thumb, b: Thumb): number => {
  const [width, height] = [Math.min(a.width, b.width), Math.min(a.height, b.height)];
  if (Math.abs(a.height - b.height) > 0.15 * Math.max(a.height, b.height)) return 0;
  let [ab, aa, bb] = [0, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [p, q] = [a.ink[y * a.width + x], b.ink[y * b.width + x]];
      ab += p * q;
      aa += p * p;
      bb += q * q;
    }
  }
  // Two sheets with nothing on them are the same.
  const [empty, other] = [aa, bb].map(sum => sum < 0.002 * width * height);
  if (empty || other) return empty && other ? 1 : 0;
  return ab / Math.sqrt(aa * bb);
};

/**
 * How alike each page of `a` is to each of `b`, from 0 to 1. What is redacted counts for neither: which page belongs beside
 * which would tell whether the other document has the same there.
 */
function* likenesses(a: readonly PageLook[], b: readonly PageLook[]): Generator<void, Float64Array> {
  const table = new Float64Array(a.length * b.length);
  // By the words first: each two that follow each other are looked up in the pages that have them.
  const pages = new Map<string, { page: number; count: number }[]>();
  for (const [page, { words }] of b.entries()) {
    for (const [name, count] of pairsIn(words)) {
      const known = pages.get(name);
      if (known) known.push({ page, count });
      else pages.set(name, [{ page, count }]);
    }
    yield;
  }
  for (const [i, { words }] of a.entries()) {
    for (const [name, count] of pairsIn(words)) for (const other of pages.get(name) ?? []) table[i * b.length + other.page] += Math.min(count, other.count);
    const own = words.filter(word => !isCovered(word)).length;
    const hidden = words.length - own;
    for (let j = 0; j < b.length; j += 1) {
      const { length } = b[j].words;
      const others = hidden ? Math.max(Math.min(own, length), length - hidden) : length;
      table[i * b.length + j] *= 2 / Math.max(1, own - 1 + (others - 1));
    }
    yield;
  }
  // A page that says little is known by its look, and so is what is held against it.
  const [scantInA, scantInB] = [a.map(isScant), b.map(isScant)];
  const hiddenInA = a.map(isMostlyHidden);
  const byLook = (page: PageLook, other: PageLook, byWords: number, isBoth: boolean): number => {
    // One that could not be drawn may be any of those that say as little. Nobody is told that it was taken out.
    if (!page.thumb || !other.thumb) return Math.max(byWords, isBoth ? ALIKE : 0);
    const look = likenessOf(page.thumb, other.thumb);
    // It is put on the scale of the words, where much less than all is a good deal.
    return Math.max(byWords, look < ALIKE_BY_LOOK ? 0 : (look - ALIKE_BY_LOOK) / (1 - ALIKE_BY_LOOK) + ALIKE);
  };
  for (const [i, page] of a.entries()) {
    for (const [j, other] of b.entries()) {
      const [isBoth, place] = [scantInA[i] && scantInB[j], i * b.length + j];
      if (scantInA[i] || scantInB[j]) table[place] = byLook(page, other, isBoth ? table[place] / 2 : table[place], isBoth);
      // One of which hardly anything is left may be any of them, and stands beside the one that its place leaves for it.
      if (hiddenInA[i]) table[place] = Math.max(table[place], ALIKE);
    }
    yield;
  }
  return table;
}

/**
 * Puts the pages of two documents beside each other, so that together they are as alike as can be and stay in their order.
 * A page that was put in is then beside nothing, and the ones behind it are beside their own. What is left over on both
 * sides and is the same was moved.
 */
export function* pairPages(a: readonly PageLook[], b: readonly PageLook[]): Generator<void, PagePair[]> {
  const alike = yield* likenesses(a, b);
  const at = (i: number, j: number): number => alike[i * b.length + j];
  /** Two pages that are the same are worth more than several that are a little alike, as those of a form are. */
  const worth = (i: number, j: number): number => at(i, j) ** 3;
  const width = b.length + 1;
  const best = new Float64Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      const together = at(i, j) >= ALIKE ? best[(i + 1) * width + j + 1] + worth(i, j) : 0;
      best[i * width + j] = Math.max(best[(i + 1) * width + j], best[i * width + j + 1], together);
    }
  }

  const pairs: PagePair[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const rest = best[i * width + j];
    if (i < a.length && j < b.length && at(i, j) >= ALIKE && best[(i + 1) * width + j + 1] + worth(i, j) >= rest) pairs.push({ a: i++, b: j++ });
    else if (i < a.length && (j === b.length || best[(i + 1) * width + j] >= rest)) pairs.push({ a: i++, b: null });
    else pairs.push({ a: null, b: j++ });
  }

  const alone = pairs.filter(pair => pair.a === null || pair.b === null);
  const found = alone
    .flatMap(({ a: from }) => (from === null ? [] : alone.flatMap(({ b: to }) => (to === null ? [] : [{ from, to, likeness: at(from, to) }]))))
    .filter(({ from, likeness }) => likeness >= MOVED && !isMostlyHidden(a[from]))
    .sort((x, y) => y.likeness - x.likeness);
  const movedTo = new Map<number, number>();
  const taken = new Set<number>();
  for (const { from, to } of found) {
    if (taken.has(from) || movedTo.has(to)) continue;
    taken.add(from);
    movedTo.set(to, from);
  }
  return pairs.flatMap((pair): PagePair[] => {
    if (pair.b === null) return taken.has(pair.a as number) ? [] : [pair];
    const from = movedTo.get(pair.b);
    return from === undefined || pair.a !== null ? [pair] : [{ a: from, b: pair.b, moved: true }];
  });
}
