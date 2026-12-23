////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFPageProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Thumb } from '../domain/pairing';
import type { Bitmap } from '../domain/picture';
////////////////////////////////////////////////////////////////////////////////////////??

/** Points of the picture for a point of the page. The words of a scan are only in its picture, so it is drawn larger. */
const SCALE = 1.5;
const SCALE_OF_SCAN = 2.5;
/** A plan is drawn as large as this allows. */
const MOST_POINTS = 4_000_000;
const THUMB_WIDTH = 40;

export const scaleFor = (sizes: readonly { width: number; height: number }[], isScan: boolean): number =>
  Math.min(isScan ? SCALE_OF_SCAN : SCALE, ...sizes.map(({ width, height }) => Math.sqrt(MOST_POINTS / (width * height))));

/** Draws a page on white. `turn` lays it another way, in degrees clockwise. */
export const drawBitmap = async (page: PDFPageProxy, scale: number, turn = 0): Promise<Bitmap> => {
  const viewport = page.getViewport({ scale, rotation: (page.rotate + turn + 360) % 360 });
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height))];
  // It is read back, and would have to come from the graphics card otherwise.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser gave no canvas to draw on.');
  try {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    const { width, height, data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width, height, data };
  } finally {
    // Safari holds on to the memory of a canvas until it has no size.
    [canvas.width, canvas.height] = [0, 0];
  }
};

/** A page as a few hundred grey squares, to tell it from others by. */
export const drawThumb = async (page: PDFPageProxy): Promise<Thumb> => {
  const { width } = page.getViewport({ scale: 1 });
  // Four times as large and then made small, so that a hair line is not lost between two squares.
  const { width: w, height: h, data } = await drawBitmap(page, (4 * THUMB_WIDTH) / width);
  const thumb: Thumb = { width: Math.floor(w / 4), height: Math.floor(h / 4), ink: new Float32Array(Math.floor(w / 4) * Math.floor(h / 4)) };
  for (let y = 0; y < thumb.height * 4; y += 1) {
    for (let x = 0; x < thumb.width * 4; x += 1) {
      const at = (y * w + x) * 4;
      thumb.ink[(y >> 2) * thumb.width + (x >> 2)] += (255 - (data[at] + data[at + 1] + data[at + 2]) / 3) / (16 * 255);
    }
  }
  return thumb;
};
