////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { expectTheTruth, pdfjsLib } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { withDensity } from '../domain/density';
////////////////////////////////////////////////////////////////////////////////////////??

/** The most that a canvas can hold on a phone. Every page up to A3 at 300 dots to the inch stays under it, or close to it. */
const MOST_PIXELS = 16_777_216;
const JPEG_QUALITY = 0.92;
const POINTS_PER_INCH = 72;

export interface DrawnPage {
  /** Its place in the file, from 0. */
  index: number;
  bytes: Uint8Array;
  /** What it was drawn at: less than was asked for when the page is very large. */
  dpi: number;
}

/**
 * Draws the pages of a finished PDF, one after the other. Only one of them is in memory at a time. The bytes are handed
 * over: they cannot be read here afterwards.
 */
export async function* drawPages(pdf: Uint8Array, type: 'image/png' | 'image/jpeg', dpi: number): AsyncGenerator<DrawnPage, void, undefined> {
  const doc = await pdfjsLib.getDocument({ data: pdf }).promise;
  const canvas = document.createElement('canvas');
  try {
    for (let index = 0; index < doc.numPages; index += 1) {
      const page = await doc.getPage(index + 1);
      const { width, height } = page.getViewport({ scale: 1 });
      const scale = Math.min(dpi / POINTS_PER_INCH, Math.sqrt(MOST_PIXELS / (width * height)));
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const canvasContext = canvas.getContext('2d');
      if (!canvasContext) throw new Error('This browser has no room to draw the page. Choose a lower resolution, or fewer pages.');
      expectTheTruth(canvasContext);
      await page.render({ canvasContext, viewport, background: '#ffffff' }).promise;
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, JPEG_QUALITY));
      if (!blob) throw new Error(`Page ${index + 1} could not be made into a picture. Choose a lower resolution, or fewer pages.`);
      page.cleanup();
      const drawnAt = scale * POINTS_PER_INCH;
      yield { index, bytes: withDensity(new Uint8Array(await blob.arrayBuffer()), drawnAt), dpi: drawnAt };
    }
  } finally {
    // Safari keeps the memory of a canvas until it is small.
    canvas.width = 0;
    canvas.height = 0;
    await doc.destroy();
  }
}
