////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { resolve } from 'node:path';
import { GlobalFonts } from '@napi-rs/canvas';
import { degrees, PDFDocument, PDFName } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf } from './engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pictureTurnedBack } from '../modules/recognition/domain/drawn';
import type { Engine } from '../modules/recognition/domain/engine';
import type { Picture, Quarter, SeenLine } from '../modules/recognition/domain/picture';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT = 'Scanned';
/** Points of a picture to one of the sheet. */
const FINE = 3;
/** What the pages are drawn at for the engine, as its driver has it. */
const READ_AT = 250 / 72;

/** A sheet of paper as it was put on the glass, and the page that was made of it. */
export interface Sheet {
  size?: [width: number, height: number];
  /** Each at a place counted from the top left corner of the sheet: where it begins, and what it stands on. */
  lines: [text: string, x: number, baseline: number, size?: number][];
  /** How it lay there, in degrees clockwise. */
  turn?: Quarter;
  lean?: number;
  /** What the page says that it is to be turned by when it is shown. */
  rotate?: number;
  /** How far from the corner of the file's page the part that is shown begins. */
  crop?: number;
  unit?: number;
}

export interface Ink {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  baseline: number;
}

const sizeOf = ({ size = [400, 300] }: Sheet): [number, number] => size;

const pen = (width: number, height: number) => {
  GlobalFonts.registerFromPath(resolve(__dirname, '../../public/fonts/arimo-regular.ttf'), FONT);
  const canvas = canvasOf(width, height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1a1a1a';
  return { canvas, ctx };
};

/** Where the ink of each word is on the sheet, line by line. */
export const inkOn = ({ lines }: Sheet): Ink[][] => {
  const { ctx } = pen(1, 1);
  return lines.map(([line, x, baseline, size = 12]) => {
    // Large, because a small letter is measured in whole points.
    ctx.font = `${size * 10}px ${FONT}`;
    let at = 0;
    return line.split(' ').map(text => {
      const { actualBoundingBoxLeft, actualBoundingBoxRight, actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(text);
      const start = x + ctx.measureText(line.slice(0, at)).width / 10;
      at += text.length + 1;
      return {
        text,
        left: start - actualBoundingBoxLeft / 10,
        right: start + actualBoundingBoxRight / 10,
        top: baseline - actualBoundingBoxAscent / 10,
        bottom: baseline + actualBoundingBoxDescent / 10,
        baseline,
      };
    });
  });
};

/** The sheet as a picture, the way it lay on the glass. */
export const pictureOf = (sheet: Sheet, fine = FINE): HTMLCanvasElement => {
  const { lines, turn = 0, lean = 0 } = sheet;
  const [w, h] = sizeOf(sheet);
  const { canvas, ctx } = pen(...((turn % 180 ? [h * fine, w * fine] : [w * fine, h * fine]) as [number, number]));
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(((turn + lean) * Math.PI) / 180);
  ctx.scale(fine, fine);
  ctx.translate(-w / 2, -h / 2);
  for (const [text, x, baseline, size = 12] of lines) {
    ctx.font = `${size}px ${FONT}`;
    ctx.fillText(text, x, baseline);
  }
  return canvas;
};

/** The same in shades of grey, for what is asked of a picture. */
export const greyPictureOf = (sheet: Sheet, fine = FINE): Picture => {
  const canvas = pictureOf(sheet, fine);
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  return { width, height, grey: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]) };
};

/** A document that came out of a scanner: each page is a picture of a sheet, and has no text. */
export const scanned = async (sheets: readonly Sheet[]): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  for (const sheet of sheets) {
    const { rotate = 0, crop = 0, unit = 1 } = sheet;
    const canvas = pictureOf(sheet) as ReturnType<typeof canvasOf>;
    const image = await doc.embedPng(canvas.toBuffer('image/png'));
    const [width, height] = [canvas.width / FINE / unit, canvas.height / FINE / unit];
    const page = doc.addPage([width + crop * 2, height + crop * 2]);
    if (crop) page.setCropBox(crop, crop, width, height);
    if (unit !== 1) page.node.set(PDFName.of('UserUnit'), doc.context.obj(unit));
    page.setRotation(degrees(rotate));
    page.drawImage(image, { x: crop, y: crop, width, height });
  }
  return doc.save();
};

const isInked = ({ width, height, grey }: Picture, { left, right, top, bottom }: Pick<Ink, 'left' | 'right' | 'top' | 'bottom'>): boolean => {
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(height, bottom); y += 1)
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(width, right); x += 1) if (grey[y * width + x] < 100) return true;
  return false;
};

/**
 * Stands in for the engine: it knows what is on the sheets, and looks which of them it was handed, and which way up. Like
 * the engine it reads lines on their side, and makes nothing of what stands on its head. `cut` is how much too narrow its
 * boxes are at both ends, in points of the sheet.
 */
export const engineThatKnows = (sheets: readonly Sheet[], { cut = 0 } = {}): Engine & { reads: number; hasEnded: boolean } => {
  const known = sheets.map(sheet => ({ size: sizeOf(sheet), lines: inkOn(sheet) }));
  const engine = {
    reads: 0,
    hasEnded: false,
    read: async (picture: Picture): Promise<SeenLine[]> => {
      engine.reads += 1;
      for (const { size, lines } of known) {
        for (const turn of [0, 90, 270, 180] as const) {
          const level = pictureTurnedBack(picture, turn);
          const across = (x: number): number => level.width / 2 + (x - size[0] / 2) * READ_AT;
          const down = (y: number): number => level.height / 2 + (y - size[1] / 2) * READ_AT;
          const placed = lines.map(line =>
            line.map(ink => ({
              ...ink,
              left: across(ink.left),
              right: across(ink.right),
              top: down(ink.top),
              bottom: down(ink.bottom),
              baseline: down(ink.baseline),
            })),
          );
          if (!placed.flat().every(ink => isInked(level, ink))) continue;
          const isUpsideDown = turn === 180;
          return placed.map((line, i) => ({
            turn: isUpsideDown ? 0 : turn,
            baseline: isUpsideDown ? picture.height - line[0].top : line[0].baseline,
            opens: i === 0,
            words: line.map(({ text, left, right, top, bottom }) =>
              isUpsideDown
                ? {
                    text: 'uey',
                    left: picture.width - right,
                    right: picture.width - left,
                    top: picture.height - bottom,
                    bottom: picture.height - top,
                    sure: 20,
                  }
                : { text, left: left + cut * READ_AT, right: right - cut * READ_AT, top, bottom, sure: 95 },
            ),
          }));
        }
      }
      return [];
    },
    end: () => {
      engine.hasEnded = true;
    },
  };
  return engine;
};
