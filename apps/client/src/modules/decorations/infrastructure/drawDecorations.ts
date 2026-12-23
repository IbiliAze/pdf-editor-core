////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { windowOf, type TextBand } from '../../document';
import { colorOf, drawDisplayText, sanitizeForFont, widthOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { batesAt } from '../domain/bates';
import { fillTemplate, inRange, numberSlot } from '../domain/layout';
////////////////////////////////////////////////////////////////////////////////////////??

/** Draw the watermark, page numbers, Bates number, header and footer onto one page. */
export async function drawDecorations(ctx: ExportCtx, index: number, total: number): Promise<void> {
  const { state } = ctx;
  const { watermark, pageNumbers, bates, header, footer } = state.decorations;
  const shown = windowOf(ctx.modelPage);
  const fileName = state.fileName || 'document';

  if (watermark?.text && inRange(watermark.pages, index, total)) {
    const font = await ctx.embedFont(watermark.font, watermark.text);
    const text = sanitizeForFont(watermark.text, font);
    const textWidth = widthOf(font, text, watermark.size);
    // Rotate about the middle of what is shown: place the baseline start so the text is
    // centred once the rotation is applied.
    const angle = watermark.angle;
    const rad = (angle * Math.PI) / 180;
    const cx = shown.x + shown.w / 2;
    const cy = shown.y + shown.h / 2;
    const halfW = textWidth / 2;
    const startX = cx - halfW * Math.cos(rad);
    const startY = cy - halfW * Math.sin(rad) + watermark.size * 0.35;
    const [px, py] = ctx.toPdf(startX, startY);
    ctx.page.drawText(text, {
      x: px,
      y: py,
      size: watermark.size / ctx.unit,
      font,
      color: colorOf(watermark.color),
      opacity: watermark.opacity,
      rotate: degrees(ctx.totalRotation - angle),
    });
  }

  if (pageNumbers?.template && inRange(pageNumbers.pages, index, total)) {
    const text = fillTemplate(pageNumbers.template, index, total, fileName, pageNumbers.startAt);
    const font = await ctx.embedFont(pageNumbers.font, text);
    const slot = numberSlot(pageNumbers.position, shown, pageNumbers.margin, pageNumbers.size);
    drawDisplayText(ctx, text, {
      x: slot.x,
      y: slot.y,
      width: slot.width,
      align: slot.align,
      size: pageNumbers.size,
      font,
      color: pageNumbers.color,
    });
  }

  // A page keeps its number in whatever file it leaves, so it is counted in the document and not in the file.
  const number = bates && batesAt(bates, state.pages.indexOf(ctx.modelPage), state.pages.length);
  if (bates && number) {
    const font = await ctx.embedFont(bates.font, number);
    const slot = numberSlot(bates.position, shown, bates.margin, bates.size);
    drawDisplayText(ctx, number, { ...slot, size: bates.size, font, color: bates.color });
  }

  for (const [band, atTop] of [
    [header, true],
    [footer, false],
  ] as [TextBand | undefined, boolean][]) {
    if (!band || !inRange(band.pages, index, total)) continue;
    const parts: [string, 'left' | 'center' | 'right'][] = [
      [band.left, 'left'],
      [band.center, 'center'],
      [band.right, 'right'],
    ];
    if (!parts.some(([t]) => t?.trim())) continue;
    const said = parts.map(([template]) => fillTemplate(template, index, total, fileName)).join(' ');
    const font = await ctx.embedFont(band.font, said);
    const { x, y, width } = numberSlot(atTop ? 'tl' : 'bl', shown, band.margin, band.size);
    for (const [template, align] of parts) {
      if (!template?.trim()) continue;
      drawDisplayText(ctx, fillTemplate(template, index, total, fileName), {
        x,
        y,
        width,
        align,
        size: band.size,
        font,
        color: band.color,
      });
    }
  }
}
