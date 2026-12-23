////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, type PDFFont } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { DEG, wrapLines, type Line, type TextBlock } from '../../document';
import { colorOf, sanitizeForFont, widthOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, EditElement } from '../domain/edits';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { originalFont } from './originalFont';
////////////////////////////////////////////////////////////////////////////////////////??

/** Unit vectors of a run's text frame in PDF space (y-up). */
function frameVectors(angleDeg: number) {
  const a = angleDeg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // along the baseline, and "up" from the baseline
  return { bx: c, by: s, ux: -s, uy: c };
}

const COVER_PAD = 0.6;

/** A line as the page itself measures it. Where it begins is known in the page's units already. */
const inPage = (line: Line, unit: number): Line => ({
  ...line,
  width: line.width / unit,
  top: line.top / unit,
  height: line.height / unit,
  baseline: line.baseline / unit,
  fontHeight: line.fontHeight / unit,
});

/** Cover an original run from `du` onwards and draw `text` in its place. */
function coverAndDraw(
  ctx: ExportCtx,
  line: Line,
  opts: {
    du: number;
    text: string;
    font: PDFFont;
    size: number;
    bg: string;
    color: string;
    /** minimum length of the covered stretch along the baseline */
    minCover: number;
  },
): void {
  const { bx, by, ux, uy } = frameVectors(line.pdfAngle);
  const above = line.baseline - line.top;
  const below = line.top + line.height - line.baseline;
  const drawn = opts.text ? opts.font.widthOfTextAtSize(opts.text, opts.size) : 0;
  const coverLen = Math.max(opts.minCover, drawn) + COVER_PAD * 2;

  const startX = line.pdfX + opts.du * bx;
  const startY = line.pdfBaseline + opts.du * by;
  const cornerX = startX - COVER_PAD * bx - (below + COVER_PAD) * ux;
  const cornerY = startY - COVER_PAD * by - (below + COVER_PAD) * uy;

  ctx.page.drawRectangle({
    x: cornerX,
    y: cornerY,
    width: coverLen,
    height: above + below + COVER_PAD * 2,
    rotate: degrees(line.pdfAngle),
    color: colorOf(opts.bg),
  });

  if (opts.text) {
    ctx.page.drawText(opts.text, {
      x: startX,
      y: startY,
      size: opts.size,
      font: opts.font,
      color: colorOf(opts.color),
      lineHeight: opts.size * 1.15,
      rotate: degrees(line.pdfAngle),
    });
  }
}

export async function drawEdit(el: EditElement, ctx: ExportCtx): Promise<void> {
  const shown = ctx.linesById[el.lineId];
  if (!shown) return;
  const { unit } = ctx;
  const line = inPage(shown, unit);
  const spec = el.font ?? line.font;
  const size = (el.size ?? shown.fontHeight) / unit;
  const tail = el.text.slice(el.keep ?? 0);
  const restyled = !!el.font || el.size != null || (!!el.baseColor && el.color !== el.baseColor);
  const font = await ctx.embedFont(spec, tail, restyled ? undefined : originalFont(ctx, line));
  const text = sanitizeForFont(tail, font);
  const du = (el.coverOffset ?? 0) / unit;

  coverAndDraw(ctx, line, {
    du,
    text,
    font,
    size,
    bg: el.bg,
    color: el.color,
    minCover: Math.max(0, line.width - du),
  });
}

export async function drawBlockEdit(el: BlockEditElement, ctx: ExportCtx): Promise<void> {
  const shown = ctx.blocksById[el.blockId];
  if (!shown) return;
  const { unit } = ctx;
  const block: TextBlock = { ...shown, width: shown.width / unit, pitch: shown.pitch / unit };
  const lines = shown.lineIds.flatMap(id => (ctx.linesById[id] ? [inPage(ctx.linesById[id], unit)] : []));
  if (!lines.length) return;

  const first = lines[0];
  const spec = el.font ?? block.font;
  const size = (el.size ?? shown.fontHeight) / unit;
  const pitch = (el.pitch ?? shown.pitch) / unit;
  const restyled = !!el.font || el.size != null || (!!el.baseColor && el.color !== el.baseColor);
  const font = await ctx.embedFont(spec, el.text, restyled ? undefined : originalFont(ctx, first));

  const wrapped = wrapLines(sanitizeForFont(el.text, font), block.width, line => widthOf(font, line, size));

  // Cover every original line where it sits.
  for (const line of lines) {
    coverAndDraw(ctx, line, {
      du: 0,
      text: '',
      font,
      size,
      bg: el.bg,
      color: el.color,
      minCover: line.width,
    });
  }
  // Re-flowed text can need more rows than the original had; cover those too.
  coverOverflow(ctx, block, lines, wrapped.length, el.bg, size);

  const { bx, by, ux, uy } = frameVectors(first.pdfAngle);
  for (let i = 0; i < wrapped.length; i++) {
    const text = wrapped[i];
    if (!text) continue;
    const w = widthOf(font, text, size);
    let du = 0;
    if (block.align === 'center') du = (block.width - w) / 2;
    else if (block.align === 'right') du = block.width - w;
    const dv = -i * pitch;
    ctx.page.drawText(text, {
      x: first.pdfX + du * bx + dv * ux,
      y: first.pdfBaseline + du * by + dv * uy,
      size,
      font,
      color: colorOf(el.color),
      rotate: degrees(first.pdfAngle),
    });
  }
}

/** Paint the background over rows the re-flowed paragraph spills onto. */
function coverOverflow(ctx: ExportCtx, block: TextBlock, lines: Line[], rows: number, bg: string, size: number): void {
  if (rows <= lines.length) return;
  const first = lines[0];
  const { bx, by, ux, uy } = frameVectors(first.pdfAngle);
  const above = first.baseline - first.top;
  const below = first.top + first.height - first.baseline;
  const pitch = block.pitch;
  for (let i = lines.length; i < rows; i++) {
    const dv = -i * pitch;
    const baseX = first.pdfX + dv * ux;
    const baseY = first.pdfBaseline + dv * uy;
    ctx.page.drawRectangle({
      x: baseX - COVER_PAD * bx - (below + COVER_PAD) * ux,
      y: baseY - COVER_PAD * by - (below + COVER_PAD) * uy,
      width: Math.max(block.width, size) + COVER_PAD * 2,
      height: above + below + COVER_PAD * 2,
      rotate: degrees(first.pdfAngle),
      color: colorOf(bg),
    });
  }
}
