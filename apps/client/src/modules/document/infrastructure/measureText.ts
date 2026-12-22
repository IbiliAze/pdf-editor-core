//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cssFontFor, type FontSpec } from '../domain';
////////////////////////////////////////////////////////////////////////////////////////??

let measureCanvas: HTMLCanvasElement | null = null;

/** Width in px of `text` rendered with the css approximation of `fontSpec`. */
export function measureText(text: string, fontSizePx: number, fontSpec: FontSpec): number {
  if (typeof document === 'undefined') return text.length * fontSizePx * 0.5;
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return 0;
  const css = cssFontFor(fontSpec);
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${fontSizePx}px ${css.fontFamily}`;
  return ctx.measureText(text).width;
}
