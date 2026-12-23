////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, type Rect, type Span } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isTicked, type FieldElement, type Heard } from './fieldElement';
import { isHidden, NOTHING_OVER, type Over } from './hidden';
import { nameFrom } from './names';
////////////////////////////////////////////////////////////////////////////////////////??

/** Words of a page that stand together, and where. */
export interface Said {
  words: string;
  at: Rect;
  /** What `at` is turned by, as with a `Line`. */
  angle: number;
  /** Somebody added them to the page or changed them, so they are none that it had when it came. */
  isAdded?: true;
}

/** A row of words on a page: a line that the page has, or one that somebody wrote. */
export interface Row {
  spans: readonly (Pick<Span, 'str' | 'x' | 'width' | 'edges' | 'off'> & { extent?: Span['extent'] })[];
  top: number;
  height: number;
  fontHeight: number;
  angle: number;
}

/** What a form is drawn with where something is to be written: it parts words from each other, and is none. */
const FILLER = /[_\s.…:*·‒–—-]/;
const isLeader = (text: string): boolean => /^(_{2,}|\.{3,}|…+|-{3,})$/.test(text);

interface Letter {
  letter: string;
  left: number;
  right: number;
  isHidden: boolean;
}

/** Whether the middle of what stands in a row is in the part of the page that is shown. */
const isInside = ({ top, height, angle }: Row, left: number, right: number, { x, y, w, h }: Rect): boolean => {
  const middle = framePoint({ angle }, (left + right) / 2, top + height / 2);
  return middle.x > x && middle.x < x + w && middle.y > y && middle.y < y + h;
};

const lettersOf = (row: Row, over: Over, shown?: Rect): Letter[] => {
  const { spans, top, height } = row;
  const isUnder = (left: number, right: number): boolean => isHidden({ x: left, y: top, w: right - left, h: height }, over, row);
  return spans.flatMap(({ str, x, width, edges, off, extent }) => {
    // Where the letters are not known they are taken to be equally wide. Which words stand beside a field is told by that, but
    // not which of them are hidden: all of them are then.
    const isKnown = edges?.length === str.length;
    const end = Math.max(x + width, extent?.right ?? 0);
    const isCut = shown && !(isInside(row, x, x, shown) && isInside(row, end, end, shown));
    const isAll = !isKnown && (isCut || off?.includes(true) || isUnder(x, end));
    return Array.from({ length: str.length }, (_, i) => {
      const [left, right] = isKnown ? edges[i] : [x + (width * i) / str.length, x + (width * (i + 1)) / str.length];
      return { letter: str[i], left, right, isHidden: isKnown ? off?.[i] || isUnder(Math.min(left, right), Math.max(left, right)) : isAll };
    });
  });
};

/**
 * Half a word is none, so one that is partly hidden is hidden as a whole. One that the edge of the part that is shown goes
 * through is on the side that its middle is on.
 */
const inWholeWords = (letters: readonly Letter[], row: Row, shown?: Rect): Letter[] => {
  const words: Letter[][] = [];
  for (const [i, one] of letters.entries()) {
    const isGoingOn = i > 0 && !FILLER.test(one.letter) && !FILLER.test(letters[i - 1].letter);
    if (isGoingOn) words.at(-1)?.push(one);
    else words.push([one]);
  }
  const isOutside = (word: readonly Letter[]): boolean => {
    const from = word.reduce((least, { left, right }) => Math.min(least, left, right), Infinity);
    const to = word.reduce((most, { left, right }) => Math.max(most, left, right), -Infinity);
    return shown !== undefined && !isInside(row, from, to, shown);
  };
  return words.flatMap(word => (word.some(({ isHidden }) => isHidden) || isOutside(word) ? word.map(one => ({ ...one, isHidden: true })) : word));
};

/**
 * The words of a line in the pieces that somebody sees: "Name: ____  Date: ____" is two of them. `shown` is the part of the
 * page that is shown.
 */
export const piecesOf = (line: Row, over: Over = NOTHING_OVER, shown?: Rect): Said[] => {
  const letters = inWholeWords(lettersOf(line, over, shown), line, shown);
  const groups: Letter[][] = [[]];
  for (let i = 0; i < letters.length;) {
    const { letter } = letters[i];
    let end = i + 1;
    while (end < letters.length && letters[end].letter === letter && /[_.\-\s]/.test(letter)) end += 1;
    const run = letters.slice(i, end).filter(({ isHidden }) => !isHidden);
    // What stands on both sides of something hidden does not stand together.
    if (run.length < end - i) groups.push([]);
    const before = letters[i - 1];
    const isWide = before && letters[i].left - before.right > line.fontHeight;
    const isGap = !letter.trim() && letters[end - 1].right - letters[i].left > line.fontHeight;
    if (isGap || isLeader(run.map(one => one.letter).join(''))) groups.push([]);
    else {
      if (isWide) groups.push([]);
      for (const one of run) groups.at(-1)?.push(one);
    }
    i = end;
  }
  return groups.flatMap(group => {
    let [from, to] = [0, group.length];
    while (from < to && FILLER.test(group[from].letter)) from += 1;
    while (to > from && FILLER.test(group[to - 1].letter)) to -= 1;
    if (from === to) return [];
    const [left, right] = [group[from].left, group[to - 1].right];
    return [
      {
        words: group
          .slice(from, to)
          .map(({ letter }) => letter)
          .join('')
          .replace(/\s+/g, ' '),
        at: { x: left, y: line.top, w: right - left, h: line.height },
        angle: line.angle,
      },
    ];
  });
};

/** The words in a text, without what a form is drawn with between them. */
const wordsIn = (text: string): string =>
  ` ${[...text]
    .map(letter => (FILLER.test(letter) ? ' ' : letter))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()} `;

/** Whether these words are among what is said, one after the other as they are here. */
export const isTold = (words: string, said: readonly Said[]): boolean => said.some(one => wordsIn(one.words).includes(wordsIn(words)));

/** How far off words may stand and still be about a field, in points. */
const LEFT = 160;
const RIGHT = 60;
const ABOVE = 16;
/** Words that reach a little into the field were meant to end before it. */
const SLACK = 4;

const nearest = (found: readonly (Said & { far: number })[], within: number): Said | undefined =>
  found.filter(({ far }) => far <= within).sort((a, b) => a.far - b.far)[0];

const inRowOf =
  (box: Rect) =>
  ({ at }: Said): boolean =>
    at.y + at.h / 2 > box.y - SLACK && at.y + at.h / 2 < box.y + box.h + SLACK;

/** The words that a field is most likely for: those before it in its row, or else those over it. After a tick box they come behind it. */
export const wordsBeside = (box: Rect, onPage: readonly Said[]): { before?: Said; behind?: Said } => {
  const said = onPage.filter(({ angle }) => !angle);
  const row = said.filter(inRowOf(box));
  const before = row.filter(({ at }) => at.x + at.w <= box.x + SLACK).map(one => ({ ...one, far: box.x - one.at.x - one.at.w }));
  const behind = row.filter(({ at }) => at.x >= box.x + box.w - SLACK).map(one => ({ ...one, far: one.at.x - box.x - box.w }));
  const over = said
    .filter(({ at }) => at.y + at.h <= box.y + SLACK && at.x < box.x + box.w && at.x + at.w > box.x)
    .map(one => ({ ...one, far: box.y - one.at.y - one.at.h }));
  return { before: nearest(before, LEFT) ?? nearest(over, ABOVE), behind: nearest(behind, RIGHT) };
};

/** What a field takes from the page: the words for its name and for a screen reader, and where it has them from. */
export const heardFor = (kind: FieldElement['kind'], box: Rect, said: readonly Said[]): Partial<Record<Heard['as'], string>> & { heard: Heard[] } => {
  const { before, behind } = wordsBeside(box, said);
  const from = ({ at, words, isAdded }: Said, ...all: Heard['as'][]): Heard[] => all.map(as => ({ as, at, words, ...(isAdded && { isAdded }) }));
  if (kind === 'radio') {
    const heard = [...(before ? from(before, 'name', 'label') : []), ...(behind ? from(behind, 'option') : [])];
    return { ...(before && { name: nameFrom(before.words), label: before.words }), ...(behind && { option: behind.words }), heard };
  }
  const about = isTicked({ kind }) ? (behind ?? before) : before;
  if (!about) return { heard: [] };
  return {
    name: nameFrom(about.words),
    label: about.words,
    heard: from(about, 'name', 'label'),
  };
};
