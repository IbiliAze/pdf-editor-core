////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { intoFrame, measureText, windowOf, type FontSpec, type NumberPosition, type Page } from '../../document';
import { BASELINE_RATIO } from '../../export';
import type { ExportState, Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { batesAt } from '../domain/bates';
import { fillTemplate, inRange, numberSlot } from '../domain/layout';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the page numbers, the header, the footer, the Bates number and the watermark say on a page, where each is drawn. */
export const decorationWords = (state: ExportState, page: Page, index: number, total: number): Words[] => {
  const { watermark, pageNumbers, bates, header, footer } = state.decorations;
  const shown = windowOf(page);
  const fileName = state.fileName || 'document';
  const words: Words[] = [];

  const place = (text: string, position: NumberPosition, { margin, size, font }: { margin: number; size: number; font: FontSpec }): void => {
    if (!text.trim()) return;
    const slot = numberSlot(position, shown, margin, size);
    const width = measureText(text, size, font);
    const indent = { left: 0, center: (slot.width - width) / 2, right: slot.width - width }[slot.align];
    words.push({ text, x: slot.x + indent, width, baseline: slot.y + size * BASELINE_RATIO, size, bold: font.bold });
  };

  if (header && inRange(header.pages, index, total)) {
    for (const [template, position] of [
      [header.left, 'tl'],
      [header.center, 'tc'],
      [header.right, 'tr'],
    ] as const)
      place(fillTemplate(template, index, total, fileName), position, header);
  }
  if (footer && inRange(footer.pages, index, total)) {
    for (const [template, position] of [
      [footer.left, 'bl'],
      [footer.center, 'bc'],
      [footer.right, 'br'],
    ] as const)
      place(fillTemplate(template, index, total, fileName), position, footer);
  }
  if (pageNumbers && inRange(pageNumbers.pages, index, total))
    place(fillTemplate(pageNumbers.template, index, total, fileName, pageNumbers.startAt), pageNumbers.position, pageNumbers);
  // It is counted in the document and not in the file, as it is drawn.
  const number = bates && batesAt(bates, state.pages.indexOf(page), state.pages.length);
  if (bates && number) place(number, bates.position, bates);

  if (watermark?.text.trim() && inRange(watermark.pages, index, total)) {
    const { text, size, font, angle } = watermark;
    const { u, v } = intoFrame(angle, { x: shown.x + shown.w / 2, y: shown.y + shown.h / 2 });
    const width = measureText(text, size, font);
    words.push({ text, x: u - width / 2, width, baseline: v + size * 0.35, size, bold: font.bold, angle });
  }
  return words;
};
