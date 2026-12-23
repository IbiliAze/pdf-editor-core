////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, type CssFont, type FontSpec, type Rect } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
import { layStamp, stampFonts, type StampLayout } from '../domain/stamp';
////////////////////////////////////////////////////////////////////////////////////////??

/** The browser looks for each letter in the same fonts as the file does, and in the same order. */
export const stampCss = (font: FontSpec): CssFont => ({
  ...cssFontFor(font),
  fontFamily: stampFonts(font)
    .map(each => cssFontFor(each).fontFamily)
    .join(', '),
});

/** Larger than it is shown, so that no browser rounds it. */
const MEASURED_AT = 100;

let ruler: CanvasRenderingContext2D | null = null;

/** Letter by letter: neither the file nor the screen draws two of them closer together than they are wide. */
const widthIn = (font: FontSpec): ((text: string, size: number) => number) => {
  ruler ??= document.createElement('canvas').getContext('2d');
  const { fontStyle, fontWeight, fontFamily } = stampCss(font);
  if (ruler) ruler.font = `${fontStyle} ${fontWeight} ${MEASURED_AT}px ${fontFamily}`;
  return (text, size) => ([...text].reduce((sum, letter) => sum + (ruler?.measureText(letter).width ?? 0), 0) * size) / MEASURED_AT;
};

/** A stamp as the screen lays it out. */
export const layOnScreen = (stamp: Pick<StampElement, 'text' | 'date' | 'size' | 'font'>): StampLayout => layStamp(stamp, widthIn(stamp.font));

/** Where a stamp is on its page, as shown: round its middle, and on its side when its page was turned by a quarter. */
export const boundsOfStamp = (el: StampElement): Rect => {
  const layout = layOnScreen(el);
  const [w, h] = (el.turn ?? 0) % 180 ? [layout.h, layout.w] : [layout.w, layout.h];
  return { x: el.x - w / 2, y: el.y - h / 2, w, h };
};
