////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { intoFrame, measureText, normRect, wrapLines, type ImageAsset } from '../../document';
import { BASELINE_RATIO } from '../../export';
import type { HiddenArea, Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { TEXT_LINE_HEIGHT, type ImageElement, type ShapeElement, type StampElement, type TextElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { layOnScreen } from './stampOnScreen';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a text box says, in the rows it has on the screen. */
export const textBoxWords = ({ text, x, y, w, size, font, align = 'left' }: TextElement): Words[] => {
  const widthOf = (row: string): number => measureText(row, size, font);
  return wrapLines(text, w, widthOf).flatMap((row, i) => {
    if (!row.trim()) return [];
    const width = widthOf(row);
    const indent = { left: 0, center: (w - width) / 2, right: w - width }[align];
    return [{ text: row, x: x + indent, width, baseline: y + size * (i * TEXT_LINE_HEIGHT + BASELINE_RATIO), size, bold: font.bold }];
  });
};

/** What a stamp says, which may be on its side. */
export const stampWords = (el: StampElement): Words[] => {
  const { w, h, lines } = layOnScreen(el);
  const angle = el.turn ?? 0;
  const { u, v } = intoFrame(angle, el);
  return lines.map(({ text, x, size, baseline }) => ({
    text,
    x: u - w / 2 + x,
    width: w - 2 * x,
    baseline: v - h / 2 + baseline,
    size,
    bold: el.font.bold,
    angle,
  }));
};

/** An ellipse as boxes, one over the other. They reach a hair past it and never less far. */
const BANDS = 12;
const bandsOf = (cx: number, cy: number, rx: number, ry: number): HiddenArea[] =>
  Array.from({ length: BANDS }, (_, i) => {
    const [from, to] = [(2 * i) / BANDS - 1, (2 * (i + 1)) / BANDS - 1];
    const nearest = from < 0 ? to : from;
    const half = rx * Math.sqrt(1 - nearest * nearest);
    return { x: cx - half, y: cy + from * ry, w: 2 * half, h: (to - from) * ry };
  });

/** A shape that is filled lies over what is beneath it, unless one can see through it. */
export const shapeHides = (el: ShapeElement): HiddenArea[] => {
  if (!el.fill || el.opacity < 1 || (el.shape !== 'rect' && el.shape !== 'ellipse')) return [];
  const box = normRect({ x: el.x, y: el.y, w: el.w, h: el.h });
  return el.shape === 'rect' ? [box] : bandsOf(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2);
};

/** Only a JPEG is sure to have no hole in it. */
export const imageHides = ({ x, y, w, h, assetId, opacity = 1 }: ImageElement, assets: Record<string, ImageAsset>): HiddenArea[] =>
  opacity === 1 && assets[assetId]?.mime === 'image/jpeg' ? [normRect({ x, y, w, h })] : [];
