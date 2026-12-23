////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rectsOverlap, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Look } from './change';
import type { PictureFound, Seen, Spot, WordPlace } from './picture';
import { Shifts } from './shifts';
import type { TextFound, ToldFound } from './found';
import type { Flow } from './quote';
import { isCovered, isHyphen, isWordy } from './word';
import { partOf, type Unnamed } from './wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

/** The words of a pair of pages, for their pictures to be compared around them. */
export interface PairWords {
  places: WordPlace[];
  /** Which word each of the places is, in the two documents, and whether it is only the hyphen that a word was parted with. */
  words: { a: number | null; b: number | null; isHyphen?: boolean }[];
  shifts: Shifts;
}

/** When so many of the words that a page has look otherwise, it is the type of the page, and no single word is meant. */
const MOST = 0.4;
const FEWEST = 10;
/**
 * Of a word of so few letters little is drawn. One bar of a letter may fill it from end to end, and where in a point of the
 * picture a stem falls makes most of how it looks.
 */
const TINY = 2;
/** From here on type is seen to be larger or smaller, in parts of its size. */
const OTHER_SIZE = 0.04;
/** And from here on it is not drawn the same. */
export const SAME_SIZE = 0.015;

const placesOn = (pages: readonly number[], page: number): number[] => pages.flatMap((at, i) => (at === page ? [i] : []));

/**
 * `turn` puts a place on the page of `b` into the frame that it is drawn in, when that page lies another way, and `isAcross`
 * says that it lies on its side.
 */
export const wordsOfPair = ({ a, b, ofA, ofB }: TextFound, pageOfA: number, pageOfB: number, turn: (rect: Rect) => Rect, isAcross = false): PairWords => {
  const places: WordPlace[] = [];
  const words: PairWords['words'] = [];
  const moved: [Rect, Rect][] = [];
  const add = (i: number | null, j: number | null, from: Rect | null, to: Rect | null, hasOnlyHyphen = false): void => {
    const by = i === null || j === null ? 1 : b.words[j].size / a.words[i].size;
    const isTurned = i === null ? Boolean(b.words[j as number].isTurned) !== isAcross : a.words[i].isTurned;
    const isTiny = i !== null && a.words[i].key.length <= TINY;
    places.push({ a: from, b: to, ...(Math.abs(by - 1) > SAME_SIZE && { by }), isTurned, isTiny });
    words.push({ a: i, b: j, isHyphen: hasOnlyHyphen });
  };
  for (const i of placesOn(a.pages, pageOfA)) {
    const { boxes } = a.words[i];
    // What covers it is a part of the picture.
    if (isCovered(a.words[i])) continue;
    const j = ofA[i];
    const other = j >= 0 && b.pages[j] === pageOfB ? b.words[j].boxes : null;
    if (other?.length === 1 && boxes.length === 1) {
      const to = turn(other[0]);
      add(i, j, boxes[0], to);
      moved.push([boxes[0], to]);
    } else {
      for (const [n, box] of boxes.entries()) add(i, null, box, null, isHyphen(a.words[i], n));
      for (const [n, box] of (other ?? []).entries()) add(null, j, null, turn(box), isHyphen(b.words[j], n));
    }
  }
  for (const j of placesOn(b.pages, pageOfB)) {
    const i = ofB[j];
    if (i < 0 || a.pages[i] !== pageOfA || isCovered(a.words[i]))
      for (const [n, box] of b.words[j].boxes.entries()) add(null, j, null, turn(box), isHyphen(b.words[j], n));
  }
  return { places, words, shifts: Shifts.between(moved) };
};

const SPOTS = [
  ['at the top left', 'at the top', 'at the top right'],
  ['on the left', 'in the middle', 'on the right'],
  ['at the bottom left', 'at the bottom', 'at the bottom right'],
] as const;

/** Where on its page something is, for whoever cannot see it. */
const spotName = ({ x, y, w, h }: Rect, width: number, height: number): string => {
  if (w > 0.8 * width && h > 0.8 * height) return 'over the whole page';
  const third = (at: number, all: number): number => Math.min(2, Math.max(0, Math.floor((at / all) * 3)));
  const across = w > 0.6 * width ? 1 : third(x + w / 2, width);
  return SPOTS[third(y + h / 2, height)][across];
};

export const within = (inner: Rect, outer: Rect): number => {
  const [w, h] = [
    Math.min(inner.x + inner.w, outer.x + outer.w) - Math.max(inner.x, outer.x),
    Math.min(inner.y + inner.h, outer.y + outer.h) - Math.max(inner.y, outer.y),
  ];
  return w > 0 && h > 0 ? (w * h) / (inner.w * inner.h) : 0;
};

const reach = (places: readonly number[]): number[] => Array.from({ length: places[places.length - 1] - places[0] + 1 }, (_, n) => places[0] + n);

const middle = (values: readonly number[]): number => values.toSorted((x, y) => x - y)[values.length >> 1];

/** A mark that has a cell to itself, as a tick in a table has, goes with no word. */
const isAlone = ({ words, pages }: Flow, i: number): boolean => {
  const isBeside = (at: number): boolean => words[at]?.cell === words[i].cell && words[at].row === words[i].row && pages[at] === pages[i];
  let [from, to] = [i, i];
  while (isBeside(from - 1)) from -= 1;
  while (isBeside(to + 1)) to += 1;
  return !words.slice(from, to + 1).some(isWordy);
};

/** A word that both have, and how it looks to be another one. */
export interface Looked {
  i: number;
  j: number;
  how: Seen;
  /** How large its type is on the other page: 1.1 is a tenth larger. */
  by: number;
}

/** How much larger the type of a page is on the other side, where there is enough of it to say so. */
export const sizeOf = (words: readonly Pick<Looked, 'by'>[]): number => (words.length >= FEWEST ? middle(words.map(({ by }) => by)) : 1);

/**
 * Whether what seems to be a line through one or two letters is the bar of an E or an a in another type: the words around
 * them are in another type as well, and there is no line through those.
 */
const isBarOfLetter = ({ words }: Flow, looks: readonly Looked[], n: number, isType: boolean): boolean => {
  const { i, how } = looks[n];
  if ((how !== 'lined' && how !== 'unlined') || words[i].key.length > TINY) return false;
  const beside = [looks[n - 1], looks[n + 1]].filter(look => look && words[look.i].row === words[i].row);
  return !beside.some(look => look.how === how) && (isType || beside.some(look => look.how === 'drawn'));
};

/**
 * Says of the words of a page that look otherwise in what, of those that follow each other in the same way together. `by` is
 * how much larger the type of the page is as a whole, and `told` what was already said of all of it.
 */
export const tellLooks = (
  row: number,
  { a, b }: Pick<ToldFound, 'a' | 'b'>,
  words: readonly Looked[],
  by: number,
  told: ReadonlySet<Look | undefined>,
): Unnamed[] => {
  // A mark goes with the word beside it.
  const isMeant = (flow: Flow, i: number): boolean => isWordy(flow.words[i]) || isAlone(flow, i);
  const both = words.filter(({ i }) => isMeant(a, i));
  if (!both.length) return [];
  const isType = told.has('drawn') || (both.length >= FEWEST && both.filter(({ how }) => how === 'drawn').length > MOST * both.length);
  const looks = both.flatMap(({ i, j, how: seen, by: own }, n): { i: number; j: number; how: Look }[] => {
    const how = isBarOfLetter(a, both, n, isType) ? 'drawn' : seen;
    if (how && how !== 'nothing' && how !== 'same' && !(isType && how === 'drawn')) return [{ i, j, how }];
    // The head of a page often stays as it was when its text is made smaller.
    return Math.abs(own - 1) > OTHER_SIZE && Math.abs(own / by - 1) > OTHER_SIZE ? [{ i, j, how: 'size' }] : [];
  });
  const groups: (typeof looks)[] = [];
  // What is redacted in the one is a word in the other.
  const isMark = (flow: Flow, i: number): boolean => !isMeant(flow, i) && !isCovered(flow.words[i]);
  const between = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from - 1) }, (_, n) => from + 1 + n);
  for (const look of looks) {
    const last = groups.at(-1)?.at(-1);
    const isNext =
      last &&
      last.how === look.how &&
      look.i - last.i === look.j - last.j &&
      between(last.i, look.i).every(i => isMark(a, i)) &&
      between(last.j, look.j).every(j => isMark(b, j));
    if (isNext) groups[groups.length - 1].push(look);
    else groups.push([look]);
  }
  const ofPage = (how: Look): Unnamed => {
    const part = (page: number) => ({ text: '', places: [{ page, boxes: [] }] });
    return { kind: 'type', row, how, a: part(a.pages[both[0].i]), b: part(b.pages[both[0].j]) };
  };
  return [
    ...(isType && !told.has('drawn') ? [ofPage('drawn')] : []),
    ...(Math.abs(by - 1) > OTHER_SIZE / 2 && !told.has('size') ? [ofPage('size')] : []),
    ...groups.map((group): Unnamed => ({
      kind: 'look',
      row,
      how: group[0].how,
      a: partOf(a, reach(group.map(({ i }) => i))),
      b: partOf(b, reach(group.map(({ j }) => j))),
    })),
  ];
};

const widened = ({ x, y, w, h }: Rect): Rect => ({ x: x - 3, y: y - 3, w: w + 6, h: h + 6 });

/** Whether something goes with the words on it: the colour behind some reaches a little over them, and a line under them from one to the next. */
export const isMarking = (at: Rect, words: readonly Rect[]): boolean => {
  const own = words.filter(rect => rectsOverlap(widened(at), rect));
  return own.length > 0 && at.w * at.h < 4 * own.reduce((sum, rect) => sum + rect.w * rect.h, 0);
};

export interface PairDrawn {
  row: number;
  a: { page: number; width: number; height: number; redactions: readonly Rect[] };
  b: { page: number };
  /** Puts a place in the picture of `b` back into the frame of its page. */
  back: (rect: Rect) => Rect;
}

/** Says what the pictures of two pages tell that their words did not. */
export const tellPicture = (
  found: ToldFound,
  { words, places }: PairWords,
  { spots, words: seen }: PictureFound,
  { row, a, b, back }: PairDrawn,
): Unnamed[] => {
  const marked = seen.flatMap((how, n) => (how && places[n].a && places[n].b ? [places[n].a] : []));
  const isTold = (spot: Spot): boolean => !spot.isAll && isMarking(spot.a ?? (spot.b as Rect), marked);
  // Of words on something larger that has another colour, that is told and not the words.
  const larger = spots.flatMap(spot => (spot.a && !isTold(spot) ? [spot.a] : []));
  // A redaction that touches a word lies over a part of its picture.
  const isTouched = (rect: Rect): boolean => a.redactions.some(redaction => rectsOverlap(redaction, rect));
  const looks = seen.map((how, n) => {
    const { a: at } = places[n];
    return at && (isTouched(at) || (how === 'ground' && larger.some(rect => within(at, rect) > 0.9))) ? null : how;
  });
  const both = words.flatMap(({ a: i, b: j }, n): Looked[] =>
    i === null || j === null ? [] : [{ i, j, how: looks[n], by: found.b.words[j].size / found.a.words[i].size }],
  );
  const changes = tellLooks(row, found, both, sizeOf(both.filter(({ i }) => isWordy(found.a.words[i]))), new Set());
  for (const spot of spots) {
    const at = spot.a ?? (spot.b as Rect);
    // That there is another picture is what the redaction does, and what stood under it is not told.
    if (!spot.isAll && a.redactions.some(rect => within(at, widened(rect)) > 0.5)) continue;
    if (isTold(spot)) continue;
    changes.push({
      kind: 'picture',
      row,
      a: spot.a && { text: '', places: [{ page: a.page, boxes: [spot.a] }] },
      b: spot.b && { text: '', places: [{ page: b.page, boxes: [back(spot.b)] }] },
      spot: spot.isAll ? 'over the whole page' : spotName(at, a.width, a.height),
      ...(words.length ? {} : { isAsPicture: true as const }),
    });
  }
  return changes;
};
