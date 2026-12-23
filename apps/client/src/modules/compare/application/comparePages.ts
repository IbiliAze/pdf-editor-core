////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rotateRectForPage, type PDFDocumentProxy, type Rect } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { tellApart, type Signs } from '../domain/apart';
import type { Change, Note } from '../domain/change';
import { FEW_LETTERS, isScant, pairPages, type PagePair, type Thumb } from '../domain/pairing';
import { blankLike, comparePictures, madeSmaller, type Bitmap, type PictureFound, type Seen, type Spot } from '../domain/picture';
import { tellPicture, within, wordsOfPair, type PairWords } from '../domain/pictureChanges';
import type { ToldFound } from '../domain/found';
import { findText } from '../domain/textChanges';
import { Shifts } from '../domain/shifts';
import { coveredRuns, isCovered, isHyphen, lettersIn, type PageRead, type Word } from '../domain/word';
import { gathered, tellWords, type Side, type Unnamed } from '../domain/wordChanges';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawBitmap, drawThumb, scaleFor } from '../infrastructure/drawing';
import { inSlices } from '../infrastructure/inSlices';
////////////////////////////////////////////////////////////////////////////////////////??

export interface ComparedPages {
  doc: PDFDocumentProxy;
  pages: PageRead[];
}

/** What was found so far. It is told after each pair of pages, so that nobody waits for the last to see the first. */
export interface Found {
  pairs: PagePair[];
  changes: Change[];
  notes: Note[];
  /** Of the pairs, how many were compared by their pictures as well. */
  done: number;
}

/** Pages of other sizes than this many points apart are told. */
const SAME_SIZE = 2;
/** What was found is told no more often than this. A list of thousands takes longer to be put together, and has to be done before the next. */
const TOLD_MS = 250;
const TOLD_MS_EACH = 0.5;
/** A page with a redaction is written as a picture this fine, and less so when it is as large as a plan. */
const PICTURED = 200 / 72;
const MOST_PICTURED = 30_000_000;
/** A page has to have so many words for it to be said which way they run. */
const ENOUGH = 5;

const thumbsOf = async ({ doc, pages }: ComparedPages, wanted: (index: number) => boolean, known: Map<number, Thumb>, signal: AbortSignal): Promise<void> => {
  for (const index of pages.keys()) {
    if (!wanted(index) || known.has(index)) continue;
    signal.throwIfAborted();
    const page = await doc.getPage(index + 1);
    try {
      known.set(index, await drawThumb(page));
    } catch {
      // It is known by its words and its place alone. That it could not be drawn is said when its picture is compared.
    } finally {
      // A scan is a great deal of memory once it is taken out of the file, and it may be the editor's own document.
      page.cleanup();
    }
  }
};

/** What a page is known by among the others. Words that cannot be made out are none. */
const wordsOf = ({ words, isGarbled }: PageRead): { words: Word[] } => ({ words: isGarbled ? [] : words });

/** Finds out which page belongs beside which. Those with next to no words are told by how they look, and only then drawn for it. */
const pairUp = async (a: ComparedPages, b: ComparedPages, signal: AbortSignal): Promise<{ pairs: PagePair[]; thumbs: Record<Side, Map<number, Thumb>> }> => {
  const thumbs = { a: new Map<number, Thumb>(), b: new Map<number, Thumb>() };
  const looks = ({ pages }: ComparedPages, own: Map<number, Thumb>) => pages.map((page, i) => ({ ...page, ...wordsOf(page), thumb: own.get(i) }));
  for (const [side, own] of [['a', a] as const, ['b', b] as const]) await thumbsOf(own, i => isScant(wordsOf(own.pages[i])), thumbs[side], signal);
  const first = await inSlices(pairPages(looks(a, thumbs.a), looks(b, thumbs.b)), signal);
  const isAlone = {
    a: new Set(first.flatMap(pair => (pair.b === null ? [pair.a] : []))),
    b: new Set(first.flatMap(pair => (pair.a === null ? [pair.b] : []))),
  };
  // A scan of a page looks like the page that it was made of, which has words.
  const hasScant = (own: ComparedPages, alone: ReadonlySet<number | null>): boolean => own.pages.some((page, i) => alone.has(i) && isScant(wordsOf(page)));
  if (!hasScant(a, isAlone.a) && !hasScant(b, isAlone.b)) return { pairs: first, thumbs };
  await thumbsOf(a, i => isAlone.a.has(i), thumbs.a, signal);
  await thumbsOf(b, i => isAlone.b.has(i), thumbs.b, signal);
  return { pairs: await inSlices(pairPages(looks(a, thumbs.a), looks(b, thumbs.b)), signal), thumbs };
};

const inkIn = (thumb: Thumb | undefined): number => (thumb ? thumb.ink.reduce((sum, value) => sum + value, 0) : 0);

/** Which pairs have to be compared as pictures alone, because one of the two has no words to be read, and what is said of that. */
const withoutWords = (pairs: readonly PagePair[], a: readonly PageRead[], b: readonly PageRead[], thumbs: Record<Side, Map<number, Thumb>>): Note[] =>
  pairs.flatMap((pair, row): Note[] => {
    if (pair.a === null || pair.b === null) return [];
    const [one, other] = [a[pair.a], b[pair.b]];
    if (one.isGarbled || other.isGarbled) return [{ row, kind: 'garbled', side: one.isGarbled && other.isGarbled ? null : one.isGarbled ? 'a' : 'b' }];
    const isEmpty = [one, other].map(({ words }) => !words.length);
    if (isEmpty[0] && isEmpty[1]) return inkIn(thumbs.a.get(pair.a)) + inkIn(thumbs.b.get(pair.b)) > 0.5 ? [{ row, kind: 'no-text', side: null }] : [];
    const letters = [one, other].map(({ words }) => lettersIn(words));
    // A stamp or a page number alone is not the text of a page that the other one has in full.
    const [least, most] = [Math.min(...letters), Math.max(...letters)];
    return least < FEW_LETTERS / 2 && most > 5 * FEW_LETTERS ? [{ row, kind: 'no-text', side: letters[0] < letters[1] ? 'a' : 'b' }] : [];
  });

const quarters = (a: PageRead, b: PageRead): number => {
  const by = (((b.angle - a.angle) % 360) + 360) % 360;
  return a.words.length >= ENOUGH && b.words.length >= ENOUGH && by % 90 === 0 ? by : 0;
};

/** What is to be said of two pages as sheets of paper. */
const tellSheets = (pairs: readonly PagePair[], a: readonly PageRead[], b: readonly PageRead[]): Unnamed[] =>
  pairs.flatMap((pair, row): Unnamed[] => {
    if (pair.a === null || pair.b === null) return [];
    const [one, other] = [a[pair.a], b[pair.b]];
    const by = quarters(one, other);
    const part = (page: number, { width, height }: PageRead) => ({ text: `${width}×${height}`, places: [{ page, boxes: [] }] });
    const parts = { a: part(pair.a, one), b: part(pair.b, other) };
    const [width, height] = by % 180 ? [other.height, other.width] : [other.width, other.height];
    return [
      ...(by ? [{ kind: 'turned' as const, row, ...parts, by }] : []),
      ...(Math.abs(one.width - width) > SAME_SIZE || Math.abs(one.height - height) > SAME_SIZE ? [{ kind: 'size' as const, row, ...parts }] : []),
    ];
  });

/** What somebody would tell first: what is said of a page as a whole, and then what is further up. */
const inOrder = (changes: readonly Change[]): Change[] => {
  const placeOf = ({ a, b }: Change): Rect | undefined => a?.places[0].boxes[0] ?? b?.places[0].boxes[0];
  const isWhole = (change: Change): number => (placeOf(change) && change.kind !== 'numbers' ? 1 : 0);
  return [...changes].sort((x, y) => {
    const [one, other] = [placeOf(x), placeOf(y)];
    return (
      x.row - y.row || isWhole(x) - isWhole(y) || (one && other ? Math.round(one.y + one.h / 2) - Math.round(other.y + other.h / 2) || one.x - other.x : 0)
    );
  });
};

/** Leaves out the words that are other ones only in the file: with nothing to see at their place, or the same on both. */
const seenAlone = (changes: readonly Change[], seen: Record<Side, ReadonlyMap<number, Seen>>): Change[] =>
  changes.filter(({ kind, words }) => {
    if (kind !== 'words' || !words) return true;
    const isUnseen = (side: Side): boolean => words[side].every(i => seen[side].get(i) === 'nothing' || seen[side].get(i) === 'same');
    return !isUnseen('a') || !isUnseen('b');
  });

/** Keeps what there is to remember of the words that have their other elsewhere. */
const remember = (signs: Signs, { ofA, ofB }: ToldFound, { words }: Pick<PairWords, 'words'>, picture: PictureFound): void => {
  for (const [n, { a: i, b: j, isHyphen: isMark }] of words.entries()) {
    const sign = picture.signs[n];
    if (!sign || isMark) continue;
    if (i !== null && ofA[i] >= 0) signs.a.set(i, [...(signs.a.get(i) ?? []), sign]);
    if (j !== null && ofB[j] >= 0) signs.b.set(j, [...(signs.b.get(j) ?? []), sign]);
  }
};

const drawPage = async ({ doc }: ComparedPages, index: number, scale: number, angle = 0): Promise<Bitmap> => {
  const page = await doc.getPage(index + 1);
  try {
    return await drawBitmap(page, scale, angle);
  } finally {
    page.cleanup();
  }
};

/**
 * Draws a page as somebody sees it of whom one of the two has a redaction. That one is a picture: its letters are softer
 * than those that are drawn as they are, and a hair line is as thick in it as a point of a fine picture and not of a coarse
 * one. So both are drawn as fine as it was written, which leaves it as it is, and are then made smaller in the same way.
 */
const drawPictured = async (own: ComparedPages, index: number, scale: number, angle: number, signal: AbortSignal): Promise<Bitmap> => {
  const { width, height } = own.pages[index];
  let fine = PICTURED;
  while (width * height * fine * fine > MOST_PICTURED && fine > 1) fine *= 0.75;
  const [wide, high] = angle % 180 ? [height, width] : [width, height];
  return inSlices(madeSmaller(await drawPage(own, index, fine, angle), wide * scale, high * scale), signal);
};

/** What is on a page that nothing belongs beside, besides its words. What a redaction left there is no drawing, and the other file has the words themselves. */
const lookAtOne = async ({ doc, pages }: ComparedPages, side: Side, index: number, found: ToldFound, signs: Signs, signal: AbortSignal): Promise<Spot[]> => {
  const [{ pages: at, words }, page] = [found[side], pages[index]];
  const scale = scaleFor([page], false);
  const proxy = await doc.getPage(index + 1);
  try {
    const drawn = await drawBitmap(proxy, scale);
    signal.throwIfAborted();
    const own = at.flatMap((own, i) =>
      own === index && (side === 'b' || !isCovered(words[i])) ? words[i].boxes.map((box, n) => ({ i, box, isMark: isHyphen(words[i], n) })) : [],
    );
    const picture = await inSlices(
      comparePictures(
        drawn,
        blankLike(drawn),
        scale,
        own.map(({ i, box }) => ({ a: box, b: null, ...(words[i].isTurned && { isTurned: true as const }) })),
        Shifts.between([]),
      ),
      signal,
    );
    remember(signs, found, { words: own.map(({ i, isMark }) => ({ a: null, b: null, [side]: i, isHyphen: isMark })) }, picture);
    return picture.spots.filter(
      spot => !page.redactions.some(rect => within(spot.a as Rect, { x: rect.x - 3, y: rect.y - 3, w: rect.w + 6, h: rect.h + 6 }) > 0.5),
    );
  } finally {
    proxy.cleanup();
  }
};

const comparePair = async (
  [a, b]: readonly [ComparedPages, ComparedPages],
  found: ToldFound,
  { row, pageOfA, pageOfB, isPicture }: { row: number; pageOfA: number; pageOfB: number; isPicture: boolean },
  seen: Record<Side, Map<number, Seen>>,
  signs: Signs,
  signal: AbortSignal,
): Promise<{ changes: Unnamed[]; notes: Note[] }> => {
  const [one, other] = [a.pages[pageOfA], b.pages[pageOfB]];
  const by = quarters(one, other);
  const { width, height } = other;
  const [turnedWidth, turnedHeight] = by % 180 ? [height, width] : [width, height];
  const turn = (rect: Rect): Rect => (by ? rotateRectForPage(rect, 0 - by, width, height) : rect);
  const back = (rect: Rect): Rect => (by ? rotateRectForPage(rect, by, turnedWidth, turnedHeight) : rect);

  const scale = scaleFor([one, other], isPicture);
  const draw = (own: ComparedPages, index: number, angle = 0): Promise<Bitmap> =>
    one.redactions.length ? drawPictured(own, index, scale, angle, signal) : drawPage(own, index, scale, angle);
  let side: Side = 'a';
  try {
    const left = await draw(a, pageOfA);
    signal.throwIfAborted();
    side = 'b';
    const right = await draw(b, pageOfB, 0 - by);
    signal.throwIfAborted();
    const words = isPicture
      ? { places: [], words: [], shifts: wordsOfPair(found, -1, -1, turn).shifts }
      : wordsOfPair(found, pageOfA, pageOfB, turn, by % 180 !== 0);
    const picture = await inSlices(comparePictures(left, right, scale, words.places, words.shifts, one.redactions.length > 0), signal);
    remember(signs, found, words, picture);
    for (const [n, { a: i, b: j }] of words.words.entries()) {
      const { [n]: how } = picture.words;
      // A word in two parts is seen when one of them is.
      const isKnown = (known: ReadonlyMap<number, Seen>, word: number): boolean => known.has(word) && known.get(word) === null;
      if (i !== null && j === null && !isKnown(seen.a, i)) seen.a.set(i, how);
      if (j !== null && i === null && !isKnown(seen.b, j)) seen.b.set(j, how);
    }
    const changes = tellPicture(found, words, picture, { row, a: { page: pageOfA, ...one }, b: { page: pageOfB }, back });
    return { changes, notes: picture.isUnlike ? [{ row, kind: 'unlike', side: null }] : [] };
  } catch (error) {
    if (signal.aborted) throw error;
    return { changes: [], notes: [{ row, kind: 'undrawn', side }] };
  }
};

/** Compares two documents whose pages are read: their words first, all of them together, and then the pictures of the pages, pair by pair. */
export const comparePages = async (a: ComparedPages, b: ComparedPages, tell: (found: Found) => void, signal: AbortSignal): Promise<Found> => {
  const { pairs, thumbs } = await pairUp(a, b, signal);
  const notes = withoutWords(pairs, a.pages, b.pages, thumbs);
  const isPicture = new Set(notes.map(({ row }) => row));
  // Words that only one of the two can have are no change.
  const legible = (side: Side, { pages }: ComparedPages): PageRead[] => {
    const silent = new Set([...isPicture].map(row => pairs[row][side]));
    return pages.map((page, i) => (silent.has(i) || page.isGarbled ? { ...page, words: [] } : page));
  };
  const [pagesOfA, pagesOfB] = [legible('a', a), legible('b', b)];

  const found = await inSlices(findText(pagesOfA, pagesOfB, pairs), signal);
  // Of a page that cannot be made out what is hidden may be made out all the same.
  const apart = a.pages.flatMap(({ words, isGarbled }, i) => (pagesOfA[i].words === words ? [] : isGarbled ? coveredRuns(words) : [words]));
  const said = await inSlices(tellWords(found, pairs, pagesOfA, pagesOfB, apart), signal);
  for (const [row, pair] of pairs.entries())
    if ((pair.a === null || pair.b === null) && !said.alone.has(row)) notes.push({ row, kind: 'run-on', side: pair.a === null ? 'b' : 'a' });

  let count = 0;
  const named = (changes: readonly Unnamed[]): Change[] =>
    changes.map(change => {
      count += 1;
      return { ...change, id: `change-${count}` };
    });
  const seen = { a: new Map<number, Seen>(), b: new Map<number, Seen>() };
  const signs: Signs = { a: new Map(), b: new Map() };
  const drawnOn: { note: Note; spots: Spot[]; side: Side; page: number }[] = [];
  let changes = named([...tellSheets(pairs, a.pages, b.pages), ...said.changes]);
  const sofar = (done: number): Found => ({
    pairs,
    changes: inOrder(gathered(seenAlone(changes, seen))),
    notes: notes.toSorted((x, y) => x.row - y.row),
    done,
  });
  tell(sofar(0));
  let since = performance.now();

  for (const [row, pair] of pairs.entries()) {
    signal.throwIfAborted();
    if (pair.a !== null && pair.b !== null) {
      const hasNoWords = isPicture.has(row) || !(pagesOfA[pair.a].words.length + pagesOfB[pair.b].words.length);
      const more = await comparePair([a, b], said.found, { row, pageOfA: pair.a, pageOfB: pair.b, isPicture: hasNoWords }, seen, signs, signal);
      changes.push(...named(more.changes));
      notes.push(...more.notes);
    } else if (!said.alone.has(row)) {
      const [side, page, own] = pair.a === null ? (['b', pair.b as number, b] as const) : (['a', pair.a, a] as const);
      try {
        const spots = await lookAtOne(own, side, page, said.found, signs, signal);
        drawnOn.push({ note: notes.find(note => note.row === row && note.kind === 'run-on') as Note, spots, side, page });
      } catch (error) {
        if (signal.aborted) throw error;
        notes.push({ row, kind: 'undrawn', side });
      }
    }
    if (performance.now() - since < Math.max(TOLD_MS, TOLD_MS_EACH * changes.length)) continue;
    tell(sofar(row + 1));
    since = performance.now();
  }

  const { looks, isMark } = await inSlices(tellApart(said.found, signs, pairs, a.pages, changes), signal);
  changes = changes.filter(change => !isMark(change)).concat(named(looks));
  for (const { note, spots, side, page } of drawnOn) {
    const partOf = ({ a: box }: Spot) => ({ text: '', places: [{ page, boxes: box ? [box] : [] }] });
    if (spots.some(spot => !isMark({ kind: 'picture', a: null, b: null, [side]: partOf(spot) }))) note.isDrawnOn = true;
  }
  return sofar(pairs.length);
};
