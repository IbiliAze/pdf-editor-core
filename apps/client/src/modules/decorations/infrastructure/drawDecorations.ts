////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { TextBand } from '../../document';
import { colorOf, drawDisplayText, sanitizeForFont, widthOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { fillTemplate, inRange, numberSlot } from '../domain/layout';
////////////////////////////////////////////////////////////////////////////////////////??

/** Draw the watermark, page numbers, header and footer onto one page. */
export async function drawDecorations(ctx: ExportCtx, index: number, total: number): Promise<void> {
  const { state } = ctx;
  const { watermark, pageNumbers, header, footer } = state.decorations;
  const { width, height } = ctx.modelPage;
  const fileName = state.fileName || 'document';

  if (watermark?.text && inRange(watermark.pages, index, total)) {
    const font = await ctx.embedFont(watermark.font, watermark.text);
    const text = sanitizeForFont(watermark.text, font);
    const textWidth = widthOf(font, text, watermark.size);
    // Rotate about the page centre: place the baseline start so the text is
    // centred once the rotation is applied.
    const angle = watermark.angle;
    const rad = (angle * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const halfW = textWidth / 2;
    const startX = cx - halfW * Math.cos(rad);
    const startY = cy - halfW * Math.sin(rad) + watermark.size * 0.35;
    const [px, py] = ctx.toPdf(startX, startY);
    ctx.page.drawText(text, {
      x: px,
      y: py,
      size: watermark.size,
      font,
      color: colorOf(watermark.color),
      opacity: watermark.opacity,
      rotate: degrees(ctx.totalRotation - angle),
    });
  }

  if (pageNumbers?.template && inRange(pageNumbers.pages, index, total)) {
    const font = await ctx.embedFont(pageNumbers.font, pageNumbers.template);
    const text = fillTemplate(pageNumbers.template, index, total, fileName, pageNumbers.startAt);
    const slot = numberSlot(pageNumbers.position, width, height, pageNumbers.margin, pageNumbers.size);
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
    const font = await ctx.embedFont(band.font, parts.map(([t]) => t).join(' '));
    const y = atTop ? band.margin : height - band.margin - band.size * 1.2;
    for (const [template, align] of parts) {
      if (!template?.trim()) continue;
      drawDisplayText(ctx, fillTemplate(template, index, total, fileName), {
        x: band.margin,
        y,
        width: width - band.margin * 2,
        align,
        size: band.size,
        font,
        color: band.color,
      });
    }
  }
}
