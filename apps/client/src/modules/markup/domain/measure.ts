////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { MM, type ElementBase, type Point, type Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** Points in each. A page is counted in points as it is shown, also where its file counts it in larger steps. */
const POINTS = { mm: MM, cm: 10 * MM, m: 1000 * MM, in: 72, ft: 12 * 72 } as const;

export type LengthUnit = keyof typeof POINTS;
export const LENGTH_UNITS = Object.keys(POINTS) as LengthUnit[];

/** What a length on the page stands for: 1 cm on the page is 2 m. Lengths are told in the unit of the second. */
export interface Scale {
  paper: number;
  paperUnit: LengthUnit;
  real: number;
  realUnit: LengthUnit;
}

/** The page itself is measured until somebody says what it is a drawing of. */
export const AS_DRAWN: Scale = { paper: 1, paperUnit: 'cm', real: 1, realUnit: 'cm' };

/** A distance between two points, or an area with three corners or more. What it comes to follows from the scale. */
export interface MeasureElement extends ElementBase {
  type: 'measure';
  points: Point[];
  color: string;
  /** Of its number. How thick its lines are goes by it. */
  size: number;
  /** While its corners are being set: the last one goes with the pointer. */
  open?: true;
}

declare module '../../document/domain/elements' {
  interface ElementMap {
    measure: MeasureElement;
  }
}
declare module '../../document/domain/parts' {
  interface DocumentParts {
    measure?: Scale;
  }
}

export const MEASURE_COLOR = '#1d4ed8';
export const MEASURE_FONT = { family: 'Arimo', bold: true, italic: false } as const;
/** How much of its colour an area is filled with. */
export const AREA_WASH = 0.12;
const SMALLEST = 10;

/** On a plan that is a metre wide, the number of a letter would be lost. */
export const sizeFor = ({ width, height }: { width: number; height: number }): number => Math.max(SMALLEST, Math.round(Math.max(width, height) / 100));

const realPerPoint = ({ paper, paperUnit, real }: Scale): number => real / (paper * POINTS[paperUnit]);

const lengthBetween = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Twice the area, with the sign of the way round. */
const twiceArea = (points: readonly Point[]): number =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + a.x * b.y - b.x * a.y;
  }, 0);

const DECIMALS: Record<LengthUnit, number> = { mm: 1, cm: 2, m: 2, in: 2, ft: 2 };

const told = (value: number, unit: LengthUnit): string => {
  const digits = DECIMALS[unit];
  // Something small would be told as nothing.
  const isSmall = value > 0 && value < 10 ** (1 - digits);
  return value.toLocaleString('en-GB', isSmall ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

export const distanceInWords = (from: Point, to: Point, scale: Scale): string =>
  `${told(lengthBetween(from, to) * realPerPoint(scale), scale.realUnit)} ${scale.realUnit}`;

export const areaInWords = (corners: readonly Point[], scale: Scale): string =>
  `${told((Math.abs(twiceArea(corners)) / 2) * realPerPoint(scale) ** 2, scale.realUnit)} ${scale.realUnit}²`;

const side = (a: Point, b: Point, p: Point): number => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
const isCrossing = (a: Point, b: Point, c: Point, d: Point): boolean => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Whether a line from the last corner to here would cross a side. What has crossed sides has no one area. */
export const crossesSides = (corners: readonly Point[], to: Point): boolean => {
  const last = corners.at(-1);
  return last !== undefined && corners.slice(1).some((corner, i) => isCrossing(corners[i], corner, last, to));
};

/** What it says. Nothing while that is not known: at the first press, and while the sides of an area cross. */
export const measureInWords = ({ points, open }: Pick<MeasureElement, 'points' | 'open'>, scale: Scale): string | null => {
  if (points.length === 2) return open || lengthBetween(points[0], points[1]) === 0 ? null : distanceInWords(points[0], points[1], scale);
  if (points.length < 3 || twiceArea(points) === 0) return null;
  const corners = points.slice(0, -1);
  const last = points[points.length - 1];
  return open && (crossesSides(corners, last) || crossesSides([...corners.slice(1), last], corners[0])) ? null : areaInWords(points, scale);
};

export interface MeasureLayout {
  stroke: number;
  /** The short strokes across the ends of a distance. */
  ends: [Point, Point][];
  /** Its words on their white ground, always upright on the page as it is shown. */
  label: { text: string; x: number; baseline: number; ground: Rect } | null;
}

/** Of the size of its number. */
const STROKE = 0.14;
const END = 0.55;
const GAP = 0.35;
const PADDING = { x: 0.4, y: 0.2 };
/** The height of a line, and of what stands on its baseline. */
const LINE = 1.15;
const STANDING = 0.92;

/** A place inside of an area: the middle of where it is widest at the height of its centre of mass, which itself may be outside. */
const middleOf = (corners: readonly Point[]): Point & { width: number } => {
  const twice = twiceArea(corners);
  const y =
    corners.reduce((sum, a, i) => {
      const b = corners[(i + 1) % corners.length];
      return sum + (a.y + b.y) * (a.x * b.y - b.x * a.y);
    }, 0) /
    (3 * twice);
  const crossings = corners
    .flatMap((a, i) => {
      const b = corners[(i + 1) % corners.length];
      return a.y > y !== b.y > y ? [a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)] : [];
    })
    .sort((a, b) => a - b);
  const spans = crossings.flatMap((to, i) => (i % 2 ? [{ middle: (crossings[i - 1] + to) / 2, width: to - crossings[i - 1] }] : []));
  const widest = spans.reduce((best, span) => (span.width > best.width ? span : best), { middle: corners[0].x, width: 0 });
  return { x: widest.middle, y, width: widest.width };
};

const within = (value: number, half: number, from: number, length: number): number => Math.min(Math.max(value, from + half), from + length - half);

/**
 * How it is drawn, on the screen and in the file: beside a distance, so that a short one is not covered, on the side where
 * there is room, and in the middle of an area, unless that is too small for it.
 */
export const layMeasure = (
  { points, size, open }: Pick<MeasureElement, 'points' | 'size' | 'open'>,
  text: string | null,
  widthOf: (text: string, size: number) => number,
  shown: Rect,
): MeasureLayout => {
  const [from, to] = points;
  const isDistance = points.length === 2 && !open;
  const length = isDistance ? lengthBetween(from, to) : 0;
  // Across the line, and upwards where that can be said.
  const up = length ? { x: (to.y - from.y) / length, y: (from.x - to.x) / length } : { x: 0, y: -1 };
  const across = up.y > 0 || (up.y === 0 && up.x < 0) ? { x: 0 - up.x, y: 0 - up.y } : up;
  const end = ({ x, y }: Point): [Point, Point] => [
    { x: x - across.x * size * END, y: y - across.y * size * END },
    { x: x + across.x * size * END, y: y + across.y * size * END },
  ];
  const layout: MeasureLayout = { stroke: size * STROKE, ends: length ? [end(from), end(to)] : [], label: null };
  if (text === null) return layout;

  const width = widthOf(text, size) + 2 * PADDING.x * size;
  const height = (LINE + 2 * PADDING.y) * size;
  const hasRoom = ({ x, y }: Point) => within(x, width / 2, shown.x, shown.w) === x && within(y, height / 2, shown.y, shown.h) === y;
  /** Beside something that reaches so far from its middle: on the one side, or on the other. */
  const beside = (of: Point, reach: number): Point => {
    const away = reach + (Math.abs(across.x) * width) / 2 + (Math.abs(across.y) * height) / 2 + size * GAP;
    const at = (sign: number): Point => ({ x: of.x + sign * across.x * away, y: of.y + sign * across.y * away });
    return [at(1), at(-1)].find(hasRoom) ?? at(1);
  };
  let middle: Point;
  if (isDistance) middle = beside({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, 0);
  else {
    const inside = middleOf(points);
    const [left, right] = [Math.min(...points.map(({ x }) => x)), Math.max(...points.map(({ x }) => x))];
    const [top, bottom] = [Math.min(...points.map(({ y }) => y)), Math.max(...points.map(({ y }) => y))];
    const isRoomy = inside.width >= width && bottom - top >= 2 * height;
    middle = isRoomy ? inside : beside({ x: (left + right) / 2, y: (top + bottom) / 2 }, (bottom - top) / 2);
  }

  const x = within(middle.x, width / 2, shown.x, shown.w) - width / 2;
  const y = within(middle.y, height / 2, shown.y, shown.h) - height / 2;
  return {
    ...layout,
    label: { text, x: x + PADDING.x * size, baseline: y + (PADDING.y + STANDING) * size, ground: { x, y, w: width, h: height } },
  };
};
