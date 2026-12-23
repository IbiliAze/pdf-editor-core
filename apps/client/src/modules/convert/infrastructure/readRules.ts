////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { intoFrame, multiply, pdfjsLib, totalRotation, type Matrix, type Page, type Point, type SourceDoc } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { NO_RULES, type Rules } from '../domain/rules';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is thinner than this is a line, however it was drawn. In points. */
const THIN = 3;
/** And what is shorter than this is a part of a letter or a picture. */
const SHORT = 8;
/** As wide and as high as the dot of a list, which is then as high as it is wide. */
const DOT = { least: 1.2, most: 7 };

interface Segment {
  a: Point;
  b: Point;
  isCurved: boolean;
}

const { OPS } = pdfjsLib;
/** How many numbers each part of a path has. */
const NUMBERS: Record<number, number> = {
  [OPS.moveTo]: 2,
  [OPS.lineTo]: 2,
  [OPS.curveTo]: 6,
  [OPS.curveTo2]: 4,
  [OPS.curveTo3]: 4,
  [OPS.closePath]: 0,
  [OPS.rectangle]: 4,
};
const STROKES = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const FILLS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

/** The parts of a path, each closed one by itself. */
const partsOf = (ops: readonly number[], numbers: ArrayLike<number>): Segment[][] => {
  const parts: Segment[][] = [];
  let at = 0;
  let [start, here]: Point[] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  const to = (next: Point, isCurved = false): void => {
    parts.at(-1)?.push({ a: here, b: next, isCurved });
    here = next;
  };
  for (const op of ops) {
    const own = Array.from({ length: NUMBERS[op] ?? 0 }, (_, i) => numbers[at + i]);
    at += own.length;
    if (op === OPS.moveTo) {
      start = here = { x: own[0], y: own[1] };
      parts.push([]);
    } else if (op === OPS.lineTo) to({ x: own[0], y: own[1] });
    else if (op === OPS.closePath) to(start);
    else if (op === OPS.rectangle) {
      const [x, y, w, h] = own;
      start = here = { x, y };
      parts.push([]);
      for (const corner of [{ x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, start]) to(corner);
    } else if (own.length) to({ x: own[own.length - 2], y: own[own.length - 1] }, true);
  }
  return parts;
};

/** The lines that are drawn on a page, where they are when it is shown and seen by words that are turned by `angle`. */
export const readRules = async (page: Page, sources: Record<string, SourceDoc>, angle: number): Promise<Rules> => {
  if (page.source.kind !== 'pdf') return NO_RULES;
  const pdfPage = await sources[page.source.docId].pdfjs.getPage(page.source.pageIndex + 1);
  const { fnArray, argsArray } = await pdfPage.getOperatorList();
  const view = pdfPage.getViewport({ scale: 1, rotation: totalRotation(page) }).transform as Matrix;

  const across: { y: number; from: number; to: number }[] = [];
  const down: { x: number; from: number; to: number }[] = [];
  const dots: { x: number; y: number }[] = [];
  let matrix = view;
  const saved: Matrix[] = [];
  let path: Segment[][] = [];
  const placed = ({ x, y }: Point): { u: number; v: number } =>
    intoFrame(angle, { x: matrix[0] * x + matrix[2] * y + matrix[4], y: matrix[1] * x + matrix[3] * y + matrix[5] });

  const addLine = (us: readonly number[], vs: readonly number[], isFilled = false): void => {
    const [left, right, top, bottom] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const [wide, high] = [right - left, bottom - top];
    if (isFilled && Math.min(wide, high) > DOT.least && Math.max(wide, high) < DOT.most && Math.abs(wide - high) < 0.5)
      dots.push({ x: (left + right) / 2, y: (top + bottom) / 2 });
    if (bottom - top <= THIN && right - left >= SHORT) across.push({ y: (top + bottom) / 2, from: left, to: right });
    else if (right - left <= THIN && bottom - top >= SHORT) down.push({ x: (left + right) / 2, from: top, to: bottom });
  };
  const draw = (op: number): void => {
    for (const part of path) {
      const ends = part.map(({ a, b }) => [placed(a), placed(b)]);
      const isRound = part.length > 2 && part.every(({ isCurved, a, b }) => isCurved || (a.x === b.x && a.y === b.y));
      if (STROKES.has(op) && !isRound) {
        for (const [n, pair] of ends.entries())
          if (!part[n].isCurved)
            addLine(
              pair.map(({ u }) => u),
              pair.map(({ v }) => v),
            );
      } else if (ends.length && (isRound || FILLS.has(op)))
        addLine(
          ends.flat().map(({ u }) => u),
          ends.flat().map(({ v }) => v),
          true,
        );
    }
    path = [];
  };

  for (const [i, op] of fnArray.entries()) {
    const args = argsArray[i] as never;
    if (op === OPS.save) saved.push(matrix);
    else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) matrix = saved.pop() ?? view;
    else if (op === OPS.transform) matrix = multiply(matrix, args as Matrix);
    else if (op === OPS.paintFormXObjectBegin) {
      saved.push(matrix);
      const [own] = args as [Matrix | null];
      if (own) matrix = multiply(matrix, own);
    } else if (op === OPS.constructPath) {
      // One by one: a plan can have more parts than a call takes arguments.
      for (const part of partsOf(...(args as [number[], number[]]))) path.push(part);
    } else if (op === OPS.endPath) path = [];
    else if (STROKES.has(op) || FILLS.has(op)) draw(op);
  }
  pdfPage.cleanup();
  return { across, down, dots };
};
