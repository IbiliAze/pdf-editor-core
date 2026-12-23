////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, intoFrame, normRect, type Line, type PageText, type Point, type Rect, type Rotation } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

// A line under words or through them lies in the box of a row of text. Which side of the box is the bottom of the words is
// told by `turn`, the degrees clockwise that they are turned by on the page as shown.

export type LineMarkKind = 'underline' | 'strikeout';

/** What a row of words takes up over and under its baseline, as a multiple of its type. */
const ABOVE = 0.9;
const BELOW = 0.25;
/** How far down the box the line is. */
const DOWN: Record<LineMarkKind, number> = { underline: 0.88, strikeout: 0.56 };
const THICKNESS = 0.06;
const THINNEST = 0.6;
/** So much of a row has to be in the box that was dragged for its words to be meant. */
const ENOUGH = 0.4;

/** The corners of a box as the words in it have them: their top left, top right, bottom right and bottom left. */
export const cornersOf = ({ x, y, w, h }: Rect, turn: Rotation = 0): [Point, Point, Point, Point] => {
  const around = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  const corner = (n: number): Point => around[(n + turn / 90) % 4];
  return [corner(0), corner(1), corner(2), corner(3)];
};

const between = (a: Point, b: Point, part: number): Point => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });

/** The line itself, and how thick it is. */
export const strokeOf = (rect: Rect, kind: LineMarkKind, turn: Rotation = 0): { from: Point; to: Point; width: number } => {
  const [topLeft, topRight, bottomRight, bottomLeft] = cornersOf(rect, turn);
  const height = Math.hypot(bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y);
  return {
    from: between(topLeft, bottomLeft, DOWN[kind]),
    to: between(topRight, bottomRight, DOWN[kind]),
    width: Math.max(THINNEST, height * THICKNESS),
  };
};

interface Letter {
  character: string;
  left: number;
  right: number;
}

const lettersOf = ({ spans }: Line): Letter[] =>
  spans.flatMap(({ str, x, width, edges }) =>
    Array.from({ length: str.length }, (_, i) => {
      const [left, right] = edges?.[i] ?? [x + (width * i) / str.length, x + (width * (i + 1)) / str.length];
      return { character: str[i], left, right };
    }),
  );

/** The box around the letters of a run that lie between these two places, or nothing when there is none. */
const partOf = (line: Line, from: number, to: number): Rect | null => {
  const letters = lettersOf(line).filter(({ left, right }) => (left + right) / 2 >= from && (left + right) / 2 <= to);
  const seen = letters.filter(({ character }) => character.trim());
  if (!seen.length) return null;
  const x = Math.min(...seen.map(({ left }) => left));
  const w = Math.max(...seen.map(({ right }) => right)) - x;
  return { x, y: line.baseline - line.fontHeight * ABOVE, w, h: line.fontHeight * (ABOVE + BELOW) };
};

const squareTurn = (angle: number): Rotation | null => {
  const near = Math.round(angle / 90) * 90;
  return Math.abs(angle - near) < 0.5 ? ((((near % 360) + 360) % 360) as Rotation) : null;
};

const inFrame = (angle: number, { x, y, w, h }: Rect): Rect => {
  const [a, b] = [intoFrame(angle, { x, y }), intoFrame(angle, { x: x + w, y: y + h })];
  return normRect({ x: a.u, y: a.v, w: b.u - a.u, h: b.v - a.v });
};

const onPage = (angle: number, { x, y, w, h }: Rect): Rect => {
  const [a, b] = [framePoint({ angle }, x, y), framePoint({ angle }, x + w, y + h)];
  return normRect({ ...a, w: b.x - a.x, h: b.y - a.y });
};

/** The box around the words of this run that the dragged box takes in. */
const taken = (line: Line, turn: Rotation, dragged: Rect): Rect | null => {
  const { x, y, w, h } = inFrame(turn, dragged);
  const inside = Math.min(y + h, line.top + line.height) - Math.max(y, line.top);
  // Somebody who drags along a row draws a box with hardly any height.
  if (inside < 0 || inside < ENOUGH * Math.min(h, line.height)) return null;
  const part = partOf(line, x, x + w);
  return part && onPage(turn, part);
};

/**
 * The boxes of the words that a dragged box takes in, one for each run of them, and how these are turned. Words that stand
 * askew are left out. Where there are none, as on a scan, it is the box itself.
 */
export const wordsIn = (text: PageText | undefined, dragged: Rect): { rects: Rect[]; turn: Rotation; isText: boolean } => {
  const found = new Map<Rotation, Rect[]>();
  for (const line of text?.lines ?? []) {
    const turn = squareTurn(line.angle);
    const rect = turn === null ? null : taken(line, turn, dragged);
    if (rect && turn !== null) found.set(turn, [...(found.get(turn) ?? []), rect]);
  }
  const [most] = [...found].sort(([, a], [, b]) => b.length - a.length);
  return most ? { turn: most[0], rects: most[1], isText: true } : { turn: 0, rects: [dragged], isText: false };
};

/** So much of what is marked is enough to know it by. */
const LONGEST = 300;

/** The words that lie in these boxes, row by row: what a mark was made on. */
export const textUnder = (text: PageText | undefined, areas: readonly Rect[]): string => {
  const rows = (text?.lines ?? []).flatMap(line => {
    const turn = squareTurn(line.angle);
    if (turn === null) return [];
    const letters = lettersOf(line);
    return areas.flatMap(area => {
      const { x, y, w, h } = inFrame(turn, area);
      const middle = line.baseline - line.fontHeight * 0.3;
      if (middle < y || middle > y + h) return [];
      const under = letters.filter(({ left, right }) => (left + right) / 2 >= x && (left + right) / 2 <= x + w);
      return under.length
        ? [
            under
              .map(({ character }) => character)
              .join('')
              .trim(),
          ]
        : [];
    });
  });
  const words = rows.filter(Boolean).join(' ');
  return words.length > LONGEST ? `${words.slice(0, LONGEST).trimEnd()}…` : words;
};
