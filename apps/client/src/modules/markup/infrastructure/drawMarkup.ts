////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { BlendMode, degrees, LineCapStyle, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { wrapLines } from '../../document';
import { colorOf, drawDisplayText, sanitizeForFont, widthOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  HIGHLIGHT_COLOR,
  TEXT_LINE_HEIGHT,
  type HighlightElement,
  type ImageElement,
  type PathElement,
  type ShapeElement,
  type TextElement,
  type WhiteoutElement,
} from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

/** Broken into the lines it has on the screen. */
export async function drawTextElement(el: TextElement, ctx: ExportCtx): Promise<void> {
  if (!el.text.trim()) return;
  const font = await ctx.embedFont(el.font, el.text);
  const lines = wrapLines(sanitizeForFont(el.text, font), el.w, line => widthOf(font, line, el.size));
  drawDisplayText(ctx, lines.join('\n'), {
    x: el.x,
    y: el.y,
    width: el.w,
    size: el.size,
    font,
    color: el.color,
    lineHeight: el.size * TEXT_LINE_HEIGHT,
    align: el.align ?? 'left',
  });
}

export async function drawWhiteout(el: WhiteoutElement, ctx: ExportCtx): Promise<void> {
  ctx.page.drawRectangle({
    ...ctx.rectToPdf(el.x, el.y, el.w, el.h),
    color: el.color ? colorOf(el.color) : rgb(1, 1, 1),
  });
}

export async function drawHighlight(el: HighlightElement, ctx: ExportCtx): Promise<void> {
  ctx.page.drawRectangle({
    ...ctx.rectToPdf(el.x, el.y, el.w, el.h),
    color: colorOf(el.color || HIGHLIGHT_COLOR),
    opacity: 0.45,
    blendMode: BlendMode.Multiply,
  });
}

export async function drawPath(el: PathElement, ctx: ExportCtx): Promise<void> {
  for (let i = 1; i < el.points.length; i++) {
    const [ax, ay] = ctx.toPdf(el.points[i - 1].x, el.points[i - 1].y);
    const [bx, by] = ctx.toPdf(el.points[i].x, el.points[i].y);
    ctx.page.drawLine({
      start: { x: ax, y: ay },
      end: { x: bx, y: by },
      thickness: el.width,
      color: colorOf(el.color),
      lineCap: LineCapStyle.Round,
      ...(el.marker ? { opacity: 0.45, blendMode: BlendMode.Multiply } : {}),
    });
  }
}

const ARROW_HEAD = 3.2;

export async function drawShape(el: ShapeElement, ctx: ExportCtx): Promise<void> {
  const stroke = colorOf(el.color);
  const fill = el.fill ? colorOf(el.fill) : undefined;

  if (el.shape === 'rect') {
    const r = ctx.rectToPdf(el.x, el.y, el.w, el.h);
    ctx.page.drawRectangle({
      ...r,
      borderColor: stroke,
      borderWidth: el.strokeWidth,
      borderOpacity: el.opacity,
      ...(fill ? { color: fill, opacity: el.opacity } : { opacity: 0 }),
    });
    return;
  }

  if (el.shape === 'ellipse') {
    const r = ctx.rectToPdf(el.x, el.y, el.w, el.h);
    ctx.page.drawEllipse({
      x: r.x + r.width / 2,
      y: r.y + r.height / 2,
      xScale: r.width / 2,
      yScale: r.height / 2,
      borderColor: stroke,
      borderWidth: el.strokeWidth,
      borderOpacity: el.opacity,
      ...(fill ? { color: fill, opacity: el.opacity } : { opacity: 0 }),
    });
    return;
  }

  const [ax, ay] = ctx.toPdf(el.x, el.y);
  const [bx, by] = ctx.toPdf(el.x + el.w, el.y + el.h);
  ctx.page.drawLine({
    start: { x: ax, y: ay },
    end: { x: bx, y: by },
    thickness: el.strokeWidth,
    color: stroke,
    opacity: el.opacity,
  });

  if (el.shape === 'arrow') {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;
    const ux = dx / len;
    const uy = dy / len;
    const size = Math.max(4, el.strokeWidth * ARROW_HEAD);
    // Two short strokes back from the tip read as an arrowhead at any weight
    // and need no filled path.
    for (const sign of [1, -1]) {
      const wingX = -ux * size - sign * uy * size * 0.55;
      const wingY = -uy * size + sign * ux * size * 0.55;
      ctx.page.drawLine({
        start: { x: bx, y: by },
        end: { x: bx + wingX, y: by + wingY },
        thickness: el.strokeWidth,
        color: stroke,
        opacity: el.opacity,
      });
    }
  }
}

/**
 * The picture is put into the file once, however often it is shown. pdf-lib places it by its own bottom left corner and
 * turns it around that, and which corner of its box as shown that is depends on how far it was turned with its page.
 */
export async function drawImage(el: ImageElement, ctx: ExportCtx): Promise<void> {
  const asset = ctx.state.assets[el.assetId];
  if (!asset) return;
  const image = await ctx.once(`image:${el.assetId}`, () => (asset.mime === 'image/png' ? ctx.out.embedPng(asset.bytes) : ctx.out.embedJpg(asset.bytes)));
  const turn = el.turn ?? 0;
  const [width, height] = turn % 180 ? [el.h, el.w] : [el.w, el.h];
  const [x, y] = ctx.toPdf(turn === 180 || turn === 270 ? el.x + el.w : el.x, turn === 0 || turn === 270 ? el.y + el.h : el.y);
  ctx.page.drawImage(image, { x, y, width, height, rotate: degrees(ctx.totalRotation - turn), opacity: el.opacity ?? 1 });
}
