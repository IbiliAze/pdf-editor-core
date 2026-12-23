/** `[a, b]`: the thing at `a` on the one side is the one at `b` on the other. */
export type Match = readonly [a: number, b: number];

interface Stretch {
  a: readonly [from: number, to: number];
  b: readonly [from: number, to: number];
}

/** What stands only once on both sides holds the two together: so many words in a row, and fewer where that finds nothing. */
const ANCHORS = [4, 2, 1];
/** A stretch this small is matched word by word, and one this large that nothing holds together is not matched at all. */
const SMALL = 40_000;
const LARGEST = 16_000_000;
/** So many steps of the work are done before whoever asked for it may rest. */
const STEPS = 60_000;

/** The places of every row of `length` keys that stands once in this stretch. */
const uniqueIn = (keys: ArrayLike<number>, [from, to]: readonly [number, number], length: number): Map<string, number> => {
  const places = new Map<string, number>();
  for (let i = from; i + length <= to; i += 1) {
    let name = `${keys[i]}`;
    for (let n = 1; n < length; n += 1) name += ` ${keys[i + n]}`;
    places.set(name, places.has(name) ? -1 : i);
  }
  return places;
};

/** The most of these pairs that are in the same order on both sides. */
const inOrder = (pairs: readonly Match[]): Match[] => {
  const ends: number[] = [];
  const before: number[] = [];
  for (const [n, [, b]] of pairs.entries()) {
    let [low, high] = [0, ends.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (pairs[ends[middle]][1] < b) low = middle + 1;
      else high = middle;
    }
    before[n] = low ? ends[low - 1] : -1;
    ends[low] = n;
  }
  const kept: Match[] = [];
  for (let n = ends.at(-1) ?? -1; n >= 0; n = before[n]) kept.push(pairs[n]);
  return kept.reverse();
};

/** Finds what a small stretch has in common, the most of it and the longest pieces: `weights` says how much a key is worth. */
function* matchClosely(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  weights: ArrayLike<number>,
  { a: [a0, a1], b: [b0, b1] }: Stretch,
): Generator<void, Match[]> {
  const [rows, columns] = [a1 - a0, b1 - b0];
  // From the end, so that the way back is read from the beginning. 1 is a match, 2 leaves one of `a` out, 3 one of `b`.
  const ways = new Uint8Array(rows * columns);
  let below = new Int32Array(columns + 1);
  let here = new Int32Array(columns + 1);
  let steps = 0;
  for (let i = rows - 1; i >= 0; i -= 1) {
    const key = a[a0 + i];
    const row = i * columns;
    here[columns] = 0;
    for (let j = columns - 1; j >= 0; j -= 1) {
      let [best, way] = below[j] >= here[j + 1] ? [below[j], 2] : [here[j + 1], 3];
      if (key === b[b0 + j]) {
        // A word is worth more beside the next one that is the same.
        const goesOn = i + 1 < rows && j + 1 < columns && ways[row + columns + j + 1] === 1 ? 1 : 0;
        const worth = below[j + 1] + weights[key] + goesOn;
        if (worth >= best) [best, way] = [worth, 1];
      }
      here[j] = best;
      ways[row + j] = way;
    }
    [below, here] = [here, below];
    steps += columns;
    if (steps > STEPS) {
      steps = 0;
      yield;
    }
  }
  const matches: Match[] = [];
  for (let i = 0, j = 0; i < rows && j < columns;) {
    const way = ways[i * columns + j];
    if (way === 1) matches.push([a0 + i, b0 + j]);
    if (way !== 3) i += 1;
    if (way !== 2) j += 1;
  }
  return matches;
}

/** A long word says more about where it belongs than a short one or a comma. */
export const worthOf = (key: string): number => (/[\p{L}\p{N}]/u.test(key) ? 3 + 2 * Math.min(key.length, 8) : 2);

/**
 * Finds what two rows of words have in common, in the order that both have it in. What is the same at both ends is taken
 * first, then what stands only once on each side, and what lies between is matched word by word. It pauses now and then.
 */
export function* matchKeys<K extends string | number>(
  a: readonly K[],
  b: readonly K[],
  worth: (key: K) => number = key => worthOf(`${key}`),
): Generator<void, Match[]> {
  const numbers = new Map<K, number>();
  const weights: number[] = [];
  const numbered = (keys: readonly K[]): Int32Array =>
    Int32Array.from(keys, key => {
      const known = numbers.get(key);
      if (known !== undefined) return known;
      numbers.set(key, weights.length);
      weights.push(worth(key));
      return weights.length - 1;
    });
  const [as, bs] = [numbered(a), numbered(b)];

  const matches: Match[] = [];
  const waiting: Stretch[] = [{ a: [0, a.length], b: [0, b.length] }];
  let steps = 0;
  for (let stretch = waiting.pop(); stretch; stretch = waiting.pop()) {
    let {
      a: [a0, a1],
      b: [b0, b1],
    } = stretch;
    while (a0 < a1 && b0 < b1 && as[a0] === bs[b0]) matches.push([a0++, b0++]);
    while (a0 < a1 && b0 < b1 && as[a1 - 1] === bs[b1 - 1]) matches.push([--a1, --b1]);
    const [rows, columns] = [a1 - a0, b1 - b0];
    if (!rows || !columns) continue;
    const rest: Stretch = { a: [a0, a1], b: [b0, b1] };
    if (rows * columns <= SMALL) {
      matches.push(...(yield* matchClosely(as, bs, weights, rest)));
      yield;
      continue;
    }

    let anchors: Match[] = [];
    let length = 0;
    for (length of ANCHORS) {
      const others = uniqueIn(bs, rest.b, length);
      anchors = inOrder(
        [...uniqueIn(as, rest.a, length)].flatMap(([name, i]): Match[] => (i >= 0 && (others.get(name) ?? -1) >= 0 ? [[i, others.get(name)!]] : [])),
      );
      yield;
      if (anchors.length) break;
    }
    if (!anchors.length) {
      if (rows * columns <= LARGEST) matches.push(...(yield* matchClosely(as, bs, weights, rest)));
      continue;
    }
    for (const [i, j] of anchors) {
      // Anchors overlap where many words are the same.
      if (i < a0 || j < b0) continue;
      waiting.push({ a: [a0, i], b: [b0, j] });
      for (let n = 0; n < length; n += 1) matches.push([i + n, j + n]);
      [a0, b0] = [i + length, j + length];
    }
    waiting.push({ a: [a0, a1], b: [b0, b1] });
    steps += rows + columns;
    if (steps > STEPS) {
      steps = 0;
      yield;
    }
  }
  return matches.sort((x, y) => x[0] - y[0]);
}
