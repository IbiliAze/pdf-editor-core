////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  appendBezierCurve,
  BlendMode,
  closePath,
  cmyk,
  fill,
  fillAndStroke,
  grayscale,
  LineCapStyle,
  LineJoinStyle,
  lineTo,
  moveTo,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  rgb,
  setDashPattern,
  setFillingColor,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingColor,
  stroke,
  type Color,
  type PDFObject,
  type PDFOperator,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Point } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

// Many programs leave a mark with its place and colour and no drawing of it, and every reader makes one up, the editor's
// too. On a sheet there are no marks any more, so one is made here, much as readers do.

export interface PlainLook {
  operators: PDFOperator[];
  opacity: number;
  blend: BlendMode;
}

export const numbers = (value: PDFObject | undefined): number[] =>
  value instanceof PDFArray ? value.asArray().map((_, i) => value.lookupMaybe(i, PDFNumber)?.asNumber() ?? 0) : [];

const valueOf = (mark: PDFDict, key: string): PDFObject | undefined => mark.lookup(PDFName.of(key));
const numbersOf = (mark: PDFDict, key: string): number[] => numbers(valueOf(mark, key));
const nameOf = (value: PDFObject | undefined): string | undefined => (value instanceof PDFName ? value.decodeText() : undefined);

const pointsOf = (values: readonly number[]): Point[] =>
  Array.from({ length: Math.floor(values.length / 2) }, (_, i) => ({ x: values[2 * i], y: values[2 * i + 1] }));

/** An empty list says that there is none, and no list at all leaves it to the reader. */
const colorOf = (mark: PDFDict, key: string, otherwise?: Color): Color | undefined => {
  if (!(valueOf(mark, key) instanceof PDFArray)) return otherwise;
  const [a, b, c, d] = numbersOf(mark, key);
  if (d !== undefined) return cmyk(a, b, c, d);
  if (c !== undefined) return rgb(a, b, c);
  return a === undefined ? undefined : grayscale(a);
};

const BLACK = grayscale(0);
const YELLOW = rgb(1, 1, 0);

interface Line {
  width: number;
  dashes: number[];
}

/** How wide its line is, or `otherwise` where that is nothing, and how long the dashes and gaps of a broken one are. */
const lineOf = (mark: PDFDict, otherwise = 0): Line => {
  const style = valueOf(mark, 'BS');
  const border = valueOf(mark, 'Border');
  const [width, dashes] =
    style instanceof PDFDict
      ? [
          style.lookupMaybe(PDFName.of('W'), PDFNumber)?.asNumber(),
          nameOf(valueOf(style, 'S')) === 'D' ? (valueOf(style, 'D') ? numbersOf(style, 'D') : [3]) : [],
        ]
      : border instanceof PDFArray
        ? [border.lookupMaybe(2, PDFNumber)?.asNumber(), border.size() > 3 ? numbers(border.lookup(3)) : []]
        : [undefined, []];
  return { width: Math.max(0, width ?? 1) || otherwise, dashes: dashes.some(length => length > 0) && dashes.every(length => length >= 0) ? dashes : [] };
};

const through = ([first, ...rest]: readonly Point[]): PDFOperator[] => [moveTo(first.x, first.y), ...rest.map(({ x, y }) => lineTo(x, y))];

/**
 * What is nothing but a line. Some programs give every mark a border of no width, and readers draw these as thin as others.
 * Around a box it does mean that there is no line.
 */
const THIN = 1;

/** Paints what `path` draws, with the mark's own line and with this inside of it. */
const painted = (mark: PDFDict, path: PDFOperator[], { width, dashes }: Line, inside?: Color): PDFOperator[] => {
  const line = width > 0 ? colorOf(mark, 'C', BLACK) : undefined;
  if (!path.length || !(line || inside)) return [];
  return [
    ...(line ? [setStrokingColor(line), setLineWidth(width), setLineJoin(LineJoinStyle.Round), ...(dashes.length ? [setDashPattern(dashes, 0)] : [])] : []),
    ...(inside ? [setFillingColor(inside)] : []),
    ...path,
    line && inside ? fillAndStroke() : line ? stroke() : fill(),
  ];
};

/** The marked line of text, with its foot and its head each from where reading starts. */
interface Marked {
  foot: [Point, Point];
  head: [Point, Point];
}

/**
 * Nearly every program writes the corners across, the head first, and some write them around from the foot, as the standard
 * has it. The side that the other one lies to the left of is the foot, whichever way the text runs.
 */
const markedLine = ([a, b, c, d]: Point[]): Marked => {
  const isAround = (b.x - a.x) * (d.x - c.x) + (b.y - a.y) * (d.y - c.y) < 0;
  const [one, other]: [Point, Point][] = [[a, b], isAround ? [d, c] : [c, d]];
  const isFoot = (b.x - a.x) * (other[0].y - a.y) - (b.y - a.y) * (other[0].x - a.x) > 0;
  return isFoot ? { foot: one, head: other } : { foot: other, head: one };
};

const markedLines = (mark: PDFDict): Marked[] => {
  const corners = pointsOf(numbersOf(mark, 'QuadPoints'));
  return Array.from({ length: Math.floor(corners.length / 4) }, (_, i) => markedLine(corners.slice(4 * i, 4 * i + 4)));
};

const between = (from: Point, to: Point, part: number): Point => ({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part });
/** The line through marked text at a part of its height. */
const across = ({ foot, head }: Marked, up: number): [Point, Point] => [between(foot[0], head[0], up), between(foot[1], head[1], up)];

const heightOf = ({ foot, head }: Marked): number => Math.hypot(head[0].x - foot[0].x, head[0].y - foot[0].y);

/** Lines along marked text, as thick as suits its size. */
const alongText = (mark: PDFDict, pathOf: (line: Marked) => Point[]): PDFOperator[] => {
  const color = colorOf(mark, 'C', BLACK);
  if (!color) return [];
  return markedLines(mark).flatMap(line => [setStrokingColor(color), setLineWidth(heightOf(line) / 16), ...through(pathOf(line)), stroke()]);
};

const waves = (line: Marked): Point[] => {
  const [[low], [high]] = [across(line, 0.03), across(line, 0.13)];
  const { foot } = line;
  const steps = Math.max(2, Math.round(Math.hypot(foot[1].x - foot[0].x, foot[1].y - foot[0].y) / (heightOf(line) * 0.12)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const from = i % 2 ? high : low;
    return { x: from.x + ((foot[1].x - foot[0].x) * i) / steps, y: from.y + ((foot[1].y - foot[0].y) * i) / steps };
  });
};

const highlighted = (mark: PDFDict): PDFOperator[] => {
  const color = colorOf(mark, 'C', YELLOW);
  const lines = markedLines(mark);
  if (!color || !lines.length) return [];
  return [setFillingColor(color), ...lines.flatMap(({ foot, head }) => [...through([foot[0], foot[1], head[1], head[0]]), closePath(), fill()])];
};

/** The box of a mark, so far inside its edges that a line around it does not cross them. */
const boxOf = (mark: PDFDict): { x: number; y: number; w: number; h: number } | null => {
  const [ax, ay, bx, by] = numbersOf(mark, 'Rect');
  if (by === undefined) return null;
  const { width } = lineOf(mark);
  return {
    x: Math.min(ax, bx) + width / 2,
    y: Math.min(ay, by) + width / 2,
    w: Math.max(0, Math.abs(bx - ax) - width),
    h: Math.max(0, Math.abs(by - ay) - width),
  };
};

const square = (mark: PDFDict): PDFOperator[] => {
  const box = boxOf(mark);
  if (!box) return [];
  const { x, y, w, h } = box;
  const corners = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  return painted(mark, [...through(corners), closePath()], lineOf(mark), colorOf(mark, 'IC'));
};

/** Of a quarter of a circle, how far its curve's handles reach. */
const HANDLE = 0.5523;

const circle = (mark: PDFDict): PDFOperator[] => {
  const box = boxOf(mark);
  if (!box) return [];
  const [rx, ry] = [box.w / 2, box.h / 2];
  const [x, y] = [box.x + rx, box.y + ry];
  const quarters = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ].map(([ux, uy]) =>
    appendBezierCurve(
      x + (ux - uy * HANDLE) * rx,
      y + (uy + ux * HANDLE) * ry,
      x + (ux * HANDLE - uy) * rx,
      y + (uy * HANDLE + ux) * ry,
      x - uy * rx,
      y + ux * ry,
    ),
  );
  return painted(mark, [moveTo(x + rx, y), ...quarters, closePath()], lineOf(mark), colorOf(mark, 'IC'));
};

const ARROWS = new Set(['OpenArrow', 'ClosedArrow']);
/** Half of what an arrow opens to, and how long its sides are for each point of its line's width. */
const ARROW = { angle: Math.PI / 6, length: 5 };

const line = (mark: PDFDict): PDFOperator[] => {
  const ends = pointsOf(numbersOf(mark, 'L'));
  if (ends.length < 2) return [];
  const [from, to] = ends;
  const styles = valueOf(mark, 'LE');
  const look = lineOf(mark, THIN);
  const arrowAt = (end: number, tip: Point, tail: Point): PDFOperator[] => {
    if (!(styles instanceof PDFArray) || !ARROWS.has(nameOf(styles.lookup(end)) ?? '')) return [];
    const back = Math.atan2(tail.y - tip.y, tail.x - tip.x);
    const side = (turn: number): Point => ({
      x: tip.x + Math.cos(back + turn) * ARROW.length * look.width,
      y: tip.y + Math.sin(back + turn) * ARROW.length * look.width,
    });
    return through([side(ARROW.angle), tip, side(-ARROW.angle)]);
  };
  return painted(mark, [...through([from, to]), ...arrowAt(0, from, to), ...arrowAt(1, to, from)], look);
};

const ink = (mark: PDFDict): PDFOperator[] => {
  const strokes = valueOf(mark, 'InkList');
  if (!(strokes instanceof PDFArray)) return [];
  const drawn = strokes
    .asArray()
    .map((_, i) => pointsOf(numbers(strokes.lookup(i))))
    .filter(points => points.length > 0);
  // Where the pen was only put down there is a dot, and a line of one place is none.
  const path = painted(
    mark,
    drawn.flatMap(points => through(points.length > 1 ? points : [...points, ...points])),
    lineOf(mark, THIN),
  );
  return path.length ? [setLineCap(LineCapStyle.Round), ...path] : [];
};

const corners = (mark: PDFDict, isClosed: boolean): PDFOperator[] => {
  const points = pointsOf(numbersOf(mark, 'Vertices'));
  if (points.length < 2) return [];
  const inside = isClosed ? colorOf(mark, 'IC') : undefined;
  return painted(mark, [...through(points), ...(isClosed ? [closePath()] : [])], lineOf(mark, inside ? 0 : THIN), inside);
};

const DRAWN: Record<string, (mark: PDFDict) => PDFOperator[]> = {
  Highlight: highlighted,
  Underline: mark => alongText(mark, text => across(text, 0.07)),
  StrikeOut: mark => alongText(mark, text => across(text, 0.5)),
  Squiggly: mark => alongText(mark, waves),
  Square: square,
  Circle: circle,
  Line: line,
  Ink: ink,
  Polygon: mark => corners(mark, true),
  PolyLine: mark => corners(mark, false),
};

/** A look for a mark that brought none, in the coordinates of its page. Null where nothing says what to draw. */
export const plainLook = (mark: PDFDict): PlainLook | null => {
  const kind = nameOf(valueOf(mark, 'Subtype')) ?? '';
  const operators = DRAWN[kind]?.(mark);
  if (!operators?.length) return null;
  const opacity = mark.lookupMaybe(PDFName.of('CA'), PDFNumber)?.asNumber() ?? 1;
  return { operators, opacity, blend: kind === 'Highlight' ? BlendMode.Multiply : BlendMode.Normal };
};
