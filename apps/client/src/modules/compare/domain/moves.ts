//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { APART, countBefore, IN_ORDER, NONE, ON_MOVED_PAGE, range, type Hunk, type Move, type Stretch, type Work } from './found';
import { lettersIn } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** So many words in a row that are the same are the same words, moved. */
const MOVED = 4;
const MOVED_LETTERS = 14;
/** And between two such rows so many may have been changed. */
const MENDED = 12;
/** What stands in more places than this, as noughts in a table do, does not tell where it came from. */
const PLACES = 40;
/** So many steps of the work are done before whoever asked for it may rest. */
const STEPS = 20_000;

/** A row of words that is the same on both sides: where it begins, and how long it is. */
interface Row {
  i: number;
  j: number;
  length: number;
}

/**
 * The words that may be a part of something that was moved: those without another, and those that have one with hardly any
 * beside them. Two paragraphs that changed places have a "the" or an "and" in common, which holds nothing together.
 */
const looseIn = ({ a, b, ofA, ofB, how }: Work): { a: Uint8Array; b: Uint8Array } => {
  const loose = { a: new Uint8Array(ofA.length), b: new Uint8Array(ofB.length) };
  for (let j = 0; j < b.edge; j += 1) if (ofB[j] === NONE) loose.b[j] = 1;
  for (let i = 0; i < a.edge; i += 1) {
    if (ofA[i] === NONE) loose.a[i] = 1;
    if (how[i] !== IN_ORDER) continue;
    let to = i + 1;
    while (to < a.edge && how[to] === IN_ORDER && ofA[to] === ofA[to - 1] + 1) to += 1;
    if (to - i < MOVED) for (let k = i; k < to; k += 1) [loose.a[k], loose.b[ofA[k]]] = [1, 1];
    i = to - 1;
  }
  return loose;
};

/** Every row of loose words that both have, each as long as it can be. */
function* rowsIn({ a, b, names }: Work, loose: { a: Uint8Array; b: Uint8Array }): Generator<void, Row[]> {
  const isLoose = (own: Uint8Array, place: number): boolean => own.subarray(place, place + MOVED).every(Boolean) && place + MOVED <= own.length;
  const nameAt = (own: readonly number[], place: number): string => own.slice(place, place + MOVED).join(' ');
  const starts = new Map<string, number[]>();
  for (let j = 0; j < b.words.length; j += 1) {
    if (j % STEPS === STEPS - 1) yield;
    if (!isLoose(loose.b, j)) continue;
    const name = nameAt(names.b, j);
    const known = starts.get(name);
    if (known) known.push(j);
    else starts.set(name, [j]);
  }
  const rows: Row[] = [];
  /** How far each two places that go along with each other have been looked at. */
  const seen = new Map<number, number>();
  let steps = 0;
  const isSame = (i: number, j: number): boolean => Boolean(loose.a[i] && loose.b[j]) && names.a[i] === names.b[j];
  for (let i = 0; i < a.words.length; i += 1) {
    steps += 1;
    const places = isLoose(loose.a, i) ? (starts.get(nameAt(names.a, i)) ?? []) : [];
    if (places.length <= PLACES)
      for (const j of places) {
        if (i < (seen.get(j - i) ?? 0)) continue;
        let [from, to] = [0, MOVED];
        while (isSame(i + from - 1, j + from - 1)) from -= 1;
        while (isSame(i + to, j + to)) to += 1;
        rows.push({ i: i + from, j: j + from, length: to - from });
        seen.set(j - i, i + to);
        steps += to - from;
      }
    if (steps > STEPS) {
      steps = 0;
      yield;
    }
  }
  return rows;
}

/** Finds what was moved, the longest first: rows of words that one side has here and the other there. */
function* takeMoves(work: Work): Generator<void, Move[]> {
  const { a, ofA, ofB, how } = work;
  const rows = (yield* rowsIn(work, looseIn(work))).sort((x, y) => x.length - y.length || y.i - x.i);
  yield;
  const taken = { a: new Set<number>(), b: new Set<number>() };
  const moves: Move[] = [];
  for (let row = rows.pop(); row; row = rows.pop()) {
    const { i, j, length } = row;
    const free = range(0, length).filter(n => !taken.a.has(i + n) && !taken.b.has(j + n));
    if (free.length < length) {
      // What is left of it takes its place among the others.
      let from = 0;
      for (let n = 0; n <= free.length; n += 1) {
        if (n > 0 && free[n] === free[n - 1] + 1) continue;
        const rest: Row = { i: i + free[from], j: j + free[from], length: n - from };
        if (n - from >= MOVED) {
          let at = rows.length;
          while (at > 0 && rows[at - 1].length > rest.length) at -= 1;
          rows.splice(at, 0, rest);
        }
        from = n;
      }
      continue;
    }
    const own = range(i, i + length);
    // It has to hold more together than what it takes apart.
    const apart = own.filter(place => ofA[place] !== NONE).length + own.filter((_, n) => ofB[j + n] !== NONE).length;
    if (length - apart < MOVED || lettersIn(own.map(place => a.words[place])) < MOVED_LETTERS) continue;
    for (const [n, place] of own.entries()) {
      const [m, k] = [ofA[place], ofB[j + n]];
      if (m !== NONE) ofB[m] = NONE;
      if (k !== NONE) [ofA[k], how[k]] = [NONE, APART];
      [ofA[place], ofB[j + n], how[place]] = [j + n, place, APART];
      taken.a.add(place);
      taken.b.add(j + n);
    }
    moves.push({ a: own, b: range(j, j + length) });
  }
  return moves;
}

/**
 * What has nothing between it and its place was not moved. The words of a very long text are not all matched the first time.
 * That can only be said of what is read in one go on both sides: from a page that was moved to another page it did move.
 */
function* withoutUnmoved(work: Work, moves: readonly Move[]): Generator<void, Move[]> {
  const { how, ofA, stretches } = work;
  const partOf = { a: new Int32Array(work.a.words.length).fill(NONE), b: new Int32Array(work.b.words.length).fill(NONE) };
  for (const [n, stretch] of stretches.entries()) for (const side of ['a', 'b'] as const) for (const place of stretch[side]) partOf[side][place] = n;
  yield;
  const keptIn = (stretch: Stretch): [number, number][] => stretch.a.flatMap((i): [number, number][] => (how[i] === APART ? [] : [[i, ofA[i]]]));
  const kept = new Map<number, [number, number][]>();
  const moved: Move[] = [];
  for (const move of moves) {
    const own = partOf.a[move.a[0]];
    const isInOne = own !== NONE && move.a.every(i => partOf.a[i] === own) && move.b.every(j => partOf.b[j] === own);
    const beside = isInOne ? (kept.get(own) ?? keptIn(stretches[own])) : [];
    if (!isInOne || countBefore(beside, 0, move.a[0]) !== countBefore(beside, 1, move.b[0])) {
      if (isInOne) kept.set(own, beside);
      moved.push(move);
      continue;
    }
    for (const i of move.a) how[i] = stretches[own].isMoved ? ON_MOVED_PAGE : IN_ORDER;
    kept.set(own, keptIn(stretches[own]));
    yield;
  }
  return moved;
}

/**
 * What was moved often ends with the words that what stood there before it ends with, a full stop at the least, and those
 * were taken for each other. They are given back, so that a paragraph is moved whole.
 */
const madeWhole = ({ names: { a, b }, ofA, ofB, how }: Work, { a: own, b: other }: Move, given: Set<number>): void => {
  /** Gives `i` and `j` to each other, when the two that they had can have each other as well. */
  const isSwapped = (i: number, j: number, way: 1 | -1): boolean => {
    // Another move that was made whole gave this one its own.
    if (given.has(i) && ofA[i] === j) return true;
    if (a[i] === undefined || a[i] !== b[j]) return false;
    const [k, m] =
      ofA[i] === NONE && ofB[j] >= 0 ? [ofB[j], ofA[ofB[j] - way] + way] : ofB[j] === NONE && ofA[i] >= 0 ? [ofB[ofA[i] - way] + way, ofA[i]] : [NONE, NONE];
    if (a[k] === undefined || a[k] !== b[m] || a[k] !== a[i]) return false;
    // One of these two is free, and the other is held by the one that gets another.
    if (![NONE, j].includes(ofA[k]) || ![NONE, i].includes(ofB[m])) return false;
    [ofA[i], ofB[j], ofA[k], ofB[m]] = [j, i, m, k];
    [how[i], how[k]] = [APART, how[k - way]];
    given.add(k);
    return true;
  };
  while (isSwapped(own[own.length - 1] + 1, other[other.length - 1] + 1, 1)) {
    own.push(own[own.length - 1] + 1);
    other.push(other[other.length - 1] + 1);
  }
  while (isSwapped(own[0] - 1, other[0] - 1, -1)) {
    own.unshift(own[0] - 1);
    other.unshift(other[0] - 1);
  }
};

/**
 * Finds what was moved, also when a word in it was changed: `inside` is what differs in the midst of something that was
 * moved. Notes for the words that were moved which they are on the other side.
 */
export function* findMoves(work: Work): Generator<void, { moves: Move[]; inside: Hunk[] }> {
  const parts = yield* withoutUnmoved(work, yield* takeMoves(work));
  yield;
  const given = new Set<number>();
  // Twice, for what one of the later ones gives to one before it.
  for (const move of [...parts, ...parts]) madeWhole(work, move, given);

  const moves: Move[] = [];
  const inside: Hunk[] = [];
  for (const { a, b } of parts.sort((x, y) => x.a[0] - y.a[0])) {
    const last = moves.at(-1);
    const [fromA, fromB] = [(last?.a.at(-1) ?? Infinity) + 1, (last?.b.at(-1) ?? Infinity) + 1];
    const isNext = last && a[0] >= fromA && b[0] >= fromB && a[0] - fromA + b[0] - fromB <= MENDED;
    const [own, other] = isNext ? [range(fromA, a[0]), range(fromB, b[0])] : [[], []];
    if (isNext && own.every(i => work.ofA[i] === NONE) && other.every(j => work.ofB[j] === NONE)) {
      if (own.length || other.length) inside.push({ a: own, b: other });
      last.a = last.a.concat(own, a);
      last.b = last.b.concat(other, b);
    } else moves.push({ a: [...a], b: [...b] });
  }
  return { moves, inside };
}
