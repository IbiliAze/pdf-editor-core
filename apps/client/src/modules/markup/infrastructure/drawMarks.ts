////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { BlendMode, degrees, drawLine, drawRectangle, LineCapStyle, PDFArray, PDFName, PDFNumber, PDFOperator, PDFOperatorNames, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { hexToRgb01, unionRect, type Point, type Rect } from '../../document';
import { colorOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Comment } from '../domain/comments';
import { HIGHLIGHT_COLOR, type HighlightElement, type LineMarkElement } from '../domain/elements';
import { cornersOf, strokeOf } from '../domain/lineMarks';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { writeComment } from './writeComments';
////////////////////////////////////////////////////////////////////////////////////////??

// A mark that nothing is said about is drawn on the page. One with a comment is an annotation, which looks the same and can
// be pressed in any reader.

/** As a marker is on paper: what is under it can be read. */
const SEE_THROUGH = 0.45;
const NOT_TURNED = degrees(0);

const numbers = (ctx: ExportCtx, values: readonly number[]): PDFArray => {
  const list = PDFArray.withContext(ctx.out.context);
  for (const value of values) list.push(PDFNumber.of(value));
  return list;
};

export const colorArray = (ctx: ExportCtx, hex: string): PDFArray => {
  const { r, g, b } = hexToRgb01(hex);
  return numbers(ctx, [r, g, b]);
};

/** A box of the page as shown, by its corners in the file. */
export const rectArray = (ctx: ExportCtx, { x, y, w, h }: Rect): PDFArray => {
  const box = ctx.rectToPdf(x, y, w, h);
  return numbers(ctx, [box.x, box.y, box.x + box.width, box.y + box.height]);
};

/** What the mark is drawn with. Readers that make up a look of their own do so where a mark brings none. */
const lookOf = (ctx: ExportCtx, rect: PDFArray, operators: PDFOperator[], isMarker: boolean): PDFRef => {
  const { context } = ctx.out;
  const { CA, ca, BM } = isMarker ? { CA: SEE_THROUGH, ca: SEE_THROUGH, BM: BlendMode.Multiply } : { CA: 1, ca: 1, BM: BlendMode.Normal };
  const look = context.formXObject([PDFOperator.of(PDFOperatorNames.SetGraphicsStateParams, [PDFName.of('Look')]), ...operators], {
    BBox: rect,
    // pdf.js goes by a look of a highlight only where it brings a state like this.
    Resources: { ExtGState: { Look: { Type: 'ExtGState', CA, ca, BM } } },
  });
  return context.register(look);
};

interface Mark {
  subtype: 'Highlight' | 'Underline' | 'StrikeOut';
  color: string;
  /** The boxes of what is marked, each from its top left over its top right and bottom right to its bottom left. */
  quads: readonly (readonly [Point, Point, Point, Point])[];
  area: Rect;
  operators: PDFOperator[];
}

const writeMark = (ctx: ExportCtx, { subtype, color, quads, area, operators }: Mark, comment: Comment, id: number): void => {
  const isMarker = subtype === 'Highlight';
  const rect = rectArray(ctx, area);
  writeComment(
    ctx.page,
    {
      Subtype: subtype,
      Rect: rect,
      // The standard says around, and everybody writes across: the readers go by that.
      QuadPoints: numbers(
        ctx,
        quads.flatMap(([topLeft, topRight, bottomRight, bottomLeft]) => [topLeft, topRight, bottomLeft, bottomRight].flatMap(({ x, y }) => ctx.toPdf(x, y))),
      ),
      C: colorArray(ctx, color),
      ...(isMarker ? { CA: SEE_THROUGH } : {}),
      AP: { N: lookOf(ctx, rect, operators, isMarker) },
    },
    comment,
    id,
  );
};

export const drawHighlight = async (el: HighlightElement, ctx: ExportCtx): Promise<void> => {
  const color = el.color || HIGHLIGHT_COLOR;
  const box = ctx.rectToPdf(el.x, el.y, el.w, el.h);
  if (!el.comment) {
    ctx.page.drawRectangle({ ...box, color: colorOf(color), opacity: SEE_THROUGH, blendMode: BlendMode.Multiply });
    return;
  }
  const { x, y, w, h } = el;
  const operators = drawRectangle({
    ...box,
    color: colorOf(color),
    borderWidth: 0,
    borderColor: undefined,
    rotate: NOT_TURNED,
    xSkew: NOT_TURNED,
    ySkew: NOT_TURNED,
  });
  writeMark(ctx, { subtype: 'Highlight', color, quads: [cornersOf(el)], area: { x, y, w, h }, operators }, el.comment, el.id);
};

const SUBTYPES = { underline: 'Underline', strikeout: 'StrikeOut' } as const;

export const drawLineMark = async (el: LineMarkElement, ctx: ExportCtx): Promise<void> => {
  const area = unionRect([...el.rects]);
  if (!area) return;
  const color = colorOf(el.color);
  const lines = el.rects.map(rect => {
    const { from, to, width } = strokeOf(rect, el.kind, el.turn);
    const [ax, ay] = ctx.toPdf(from.x, from.y);
    const [bx, by] = ctx.toPdf(to.x, to.y);
    return { start: { x: ax, y: ay }, end: { x: bx, y: by }, thickness: width / ctx.unit, color };
  });
  if (!el.comment) {
    for (const line of lines) ctx.page.drawLine(line);
    return;
  }
  const operators = lines.flatMap(line => drawLine({ ...line, lineCap: LineCapStyle.Butt }));
  writeMark(ctx, { subtype: SUBTYPES[el.kind], color: el.color, quads: el.rects.map(rect => cornersOf(rect, el.turn)), area, operators }, el.comment, el.id);
};
