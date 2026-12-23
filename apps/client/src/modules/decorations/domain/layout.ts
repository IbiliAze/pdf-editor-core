////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { parsePageRange, type FontSpec, type NumberPosition, type Rect } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

export interface DecorationSlot {
  x: number;
  y: number;
  width: number;
  align: 'left' | 'center' | 'right';
}

/** Fill {n}, {N}, {filename} and {date} in a header, footer or page number. */
export function fillTemplate(template: string, index: number, total: number, fileName: string, startAt = 1): string {
  return String(template ?? '')
    .replace(/\{n\}/g, String(index + startAt))
    .replace(/\{N\}/g, String(total + startAt - 1))
    .replace(/\{filename\}/g, fileName)
    .replace(/\{date\}/g, new Date().toLocaleDateString());
}

export const inRange = (expr: string | undefined, index: number, total: number): boolean => parsePageRange(expr ?? 'all', total).includes(index);

/** Where a page number sits, given what is shown of the page and how far from its edges. */
export function numberSlot(position: NumberPosition, shown: Rect, margin: number, size: number): DecorationSlot {
  const top = position.startsWith('t');
  const align = position.endsWith('l') ? 'left' : position.endsWith('r') ? 'right' : 'center';
  return {
    x: shown.x + margin,
    y: shown.y + (top ? margin : shown.h - margin - size * 1.2),
    width: shown.w - margin * 2,
    align,
  };
}

export const defaultFont: FontSpec = { family: 'Arimo', bold: false, italic: false };
