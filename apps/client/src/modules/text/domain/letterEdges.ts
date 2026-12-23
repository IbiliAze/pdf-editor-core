//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RawItem } from './rawText';
import { overTheirPictures, type Unseen } from './unseen';
////////////////////////////////////////////////////////////////////////////////////////??

type Spot = readonly [x: number, y: number];

/** One glyph as it is drawn: what it stands for, and its left and right end on the baseline, in the page's own space. */
export interface PlacedGlyph {
  text: string;
  from: Spot;
  to: Spot;
  /** It is in the file and not drawn, as the words are that lie over the picture of a scan. */
  unseen?: true;
  /** It is on a layer of the file that is off. */
  isOff?: true;
}

export type Edges = readonly (readonly [left: number, right: number])[];

/** How far off its piece's baseline or beginning a glyph may lie, as a part of the height of the type. */
const TOLERANCE = 0.25;
/** As near as this to where the piece begins, a first glyph is its own. */
const NEAR = 0.05;
/** How far a letter that is not drawn may lie off the one before it. pdf.js makes one piece of words that climb, a little each. */
const STEP = 0.5;
/** The widest gap over which one letter still follows another, as a part of the same. */
const SPACE = 0.5;

const isGap = (text: string): boolean => !text.trim();
/** What pdf.js draws nothing for and leaves out of the text, such as a soft hyphen. */
const isUnseen = (text: string): boolean => /^\p{Cf}+$/u.test(text);

/**
 * Where a glyph is, seen from a piece: how far along its baseline it begins and ends, or nothing when it is not on it. One
 * that is not drawn may be as far off as the one `before` it, and a step more.
 */
const seenFrom = ({ transform: [a, b, , , x, y], fontHeight }: RawItem): ((glyph: PlacedGlyph, before?: PlacedGlyph) => readonly [number, number] | null) => {
  const length = Math.hypot(a, b);
  if (!length) return () => null;
  const [cos, sin] = [a / length, b / length];
  const along = ([px, py]: Spot): number => (px - x) * cos + (py - y) * sin;
  const over = ([px, py]: Spot): number => (py - y) * cos - (px - x) * sin;
  return ({ from, to, unseen }, before) => {
    const isOn = unseen && before ? Math.abs(over(from) - over(before.from)) <= STEP * fontHeight : Math.abs(over(from)) <= TOLERANCE * fontHeight;
    return isOn ? [along(from), along(to)] : null;
  };
};

interface Match {
  edges: Edges;
  /** The glyph of each letter, and nothing for a gap. */
  letters: (PlacedGlyph | null)[];
  next: number;
}

/**
 * The letters of a piece as they follow each other from the glyph `at` on, or nothing when they are not these. Where the
 * piece ends is not asked: pdf.js makes it too short when an accent is part of a letter's glyph.
 */
const matchedFrom = (item: RawItem, glyphs: readonly PlacedGlyph[], at: number): Match | null => {
  const { str, width, fontHeight } = item;
  const place = seenFrom(item);
  const tolerance = TOLERANCE * fontHeight;
  /** The first letter is at the beginning, or behind a gap that the piece begins with. */
  const latest = isGap(str[0]) ? width : tolerance;

  const found: (readonly [number, number] | null)[] = [];
  const drawnAs: (PlacedGlyph | null)[] = [];
  let before: PlacedGlyph | undefined;
  let next = at;
  while (found.length < str.length) {
    if (isGap(str[found.length])) {
      found.push(null);
      drawnAs.push(null);
      continue;
    }
    const glyph = glyphs[next];
    if (!glyph) return null;
    next += 1;
    if (isUnseen(glyph.text)) continue;
    // pdf.js writes a ligature out, and the letters of one share its glyph.
    const letters = [glyph.text, glyph.text.normalize('NFKC')].find(text => str.startsWith(text, found.length));
    const edges = letters ? place(glyph, before) : null;
    if (!letters || !edges || edges[0] < -tolerance || (!found.some(Boolean) && edges[0] > latest)) return null;
    before = glyph;
    for (let i = 0; i < letters.length; i += 1) {
      found.push(edges);
      drawnAs.push(glyph);
    }
  }

  // A gap reaches from the letter before it to the one after.
  const edges = found.map((edge, i): readonly [number, number] => {
    if (edge) return edge;
    const before = found.slice(0, i).findLast(Boolean)?.[1] ?? 0;
    return [before, Math.max(before, found.slice(i).find(Boolean)?.[0] ?? width)];
  });
  return { edges, letters: drawnAs, next };
};

/** How far a piece reaches whose letters did not agree: its width, or further when there is more drawn right behind it. */
const reachOf = (item: RawItem, glyphs: readonly PlacedGlyph[]): number => {
  const place = seenFrom(item);
  const beside: (readonly [number, number])[] = [];
  for (const glyph of glyphs) {
    const edges = place(glyph);
    if (edges && edges[0] >= 0) beside.push(edges);
  }
  let reach = item.width;
  for (const [left, right] of beside.sort((a, b) => a[0] - b[0])) if (left <= reach + SPACE * item.fontHeight) reach = Math.max(reach, right);
  return reach;
};

/** Which letters of a piece are on a layer that is off. One whose letters did not agree is off as a whole when any glyph along it is. */
const offIn = (item: RawItem, glyphs: readonly PlacedGlyph[], letters?: Match['letters']): Pick<RawItem, 'off'> => {
  if (letters) return letters.some(letter => letter?.isOff) ? { off: letters.map(letter => Boolean(letter?.isOff)) } : {};
  const place = seenFrom(item);
  const isOff = glyphs.some(glyph => {
    const [left, right] = (glyph.isOff && place(glyph)) || [0, 0];
    return right > 0 && left < item.width;
  });
  return isOff ? { off: Array<boolean>(item.str.length).fill(true) } : {};
};

/** Where each letter comes among the glyphs, so that a piece is only tried where it could begin. */
const byLetter = (glyphs: readonly PlacedGlyph[]): Map<string, number[]> => {
  const places = new Map<string, number[]>();
  for (const [at, { text }] of glyphs.entries())
    for (const letter of new Set([text[0], text.normalize('NFKC')[0]])) {
      const known = places.get(letter);
      if (known) known.push(at);
      else places.set(letter, [at]);
    }
  return places;
};

const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

/**
 * Finds where in each piece of text its letters are. pdf.js tells how long a piece is and not where a letter lies in it,
 * but it draws every glyph somewhere, and both follow the content of the page. A piece takes edges only when its letters
 * agree with the glyphs one by one, or do when it is read backwards: text that runs from right to left is told as it is
 * said, and mostly drawn from the left. One whose letters do not agree, such as both directions in one, is told how far it
 * reaches at the most. Words that are not drawn are put where the picture has them (`unseen.ts`).
 */
export const withLetterEdges = (items: readonly RawItem[], drawn: readonly PlacedGlyph[]): RawItem[] => {
  const glyphs = drawn.filter(({ text }) => !isGap(text));
  const places = byLetter(glyphs);
  let next = 0;

  const match = (item: RawItem): Match | null => {
    const starts = places.get(item.str.trimStart()[0]) ?? [];
    // They come in the same order, so the first one from here on is nearly always the right one.
    const here = Math.max(
      starts.findIndex(at => at >= next),
      0,
    );
    // Beside a narrow letter lies another that may be the same, so a first one that is a little off is only taken when
    // none is nearer. Where a piece begins with a gap, nothing says how near its first letter should be.
    let best: Match | null = null;
    const offBy = ({ edges: [[left]] }: { edges: Edges }): number => (isGap(item.str[0]) ? 0 : Math.abs(left));
    for (let tried = 0; tried < starts.length; tried += 1) {
      const found = matchedFrom(item, glyphs, starts[(here + tried) % starts.length]);
      if (found && (!best || offBy(found) < offBy(best))) best = found;
      if (best && offBy(best) <= NEAR * item.fontHeight) break;
    }
    if (best) ({ next } = best);
    return best;
  };
  const backwards = (item: RawItem): Match | null => {
    const found = RIGHT_TO_LEFT.test(item.str) ? match({ ...item, str: [...item.str].reverse().join('') }) : null;
    return found && { ...found, edges: found.edges.toReversed(), letters: found.letters.toReversed() };
  };

  const unseen = new Map<number, Unseen>();
  const seen = items.map((piece, i): RawItem => {
    const found = match(piece) ?? backwards(piece);
    const item = { ...piece, ...offIn(piece, glyphs, found?.letters) };
    if (!found) return { ...item, reach: reachOf(item, glyphs) };
    const { edges, letters } = found;
    if (letters.every(letter => !letter || letter.unseen)) unseen.set(i, { ...item, letters });
    return { ...item, edges, width: Math.max(item.width, ...edges.map(([, right]) => right)) };
  });
  const placed = overTheirPictures([...unseen.values()]);
  for (const [n, i] of [...unseen.keys()].entries()) seen[i] = placed[n];
  return seen;
};
