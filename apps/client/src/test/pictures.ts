////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFName, type PDFDocument, type PDFRawStream, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf } from './engine';
////////////////////////////////////////////////////////////////////////////////////////??

/** Three colours to a point, as a camera sees them: they run into each other, and no two points beside each other are the same. */
export const photo = (width: number, height: number): Uint8Array => {
  const points = new Uint8Array(width * height * 3);
  let noise = 7;
  for (let i = 0; i < points.length; i += 1) {
    const [x, y] = [Math.floor(i / 3) % width, Math.floor(i / 3 / width)];
    noise = (noise * 16807) % 2147483647;
    points[i] = 128 + 80 * Math.sin((x * (1 + (i % 3))) / 30) * Math.cos(y / 40) + (noise % 24);
  }
  return points;
};

/** Three colours to a point, as somebody draws them: a white ground with a few bars on it. */
export const drawing = (width: number, height: number): Uint8Array => {
  const points = new Uint8Array(width * height * 3).fill(255);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) if ((x >> 4) % 3 === 0 && (y >> 5) % 2) points.set([200, 30, 60], (y * width + x) * 3);
  }
  return points;
};

export const jpegOf = (points: Uint8Array, width: number, height: number, quality = 95): Uint8Array => {
  const canvas = canvasOf(width, height);
  const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  const image = context.createImageData(width, height);
  for (let i = 0; i < width * height; i += 1) image.data.set([points[i * 3], points[i * 3 + 1], points[i * 3 + 2], 255], i * 4);
  context.putImageData(image, 0, 0);
  return new Uint8Array((canvas as unknown as { toBuffer: (type: string, quality: number) => Buffer }).toBuffer('image/jpeg', quality));
};

/** Puts a picture into a document. Its bytes are packed, unless it says how they are already. */
export const pictureOf = ({ context }: PDFDocument, bytes: Uint8Array, says: Record<string, unknown>): PDFRef => {
  const dict = { Type: 'XObject', Subtype: 'Image', BitsPerComponent: 8, ...says } as never;
  return context.register(says.Filter ? context.stream(bytes, dict) : context.flateStream(bytes, dict));
};

/** What goes by this name on this page. */
export const pictureRef = (doc: PDFDocument, page: number, name: string): PDFRef =>
  doc.getPage(page).node.normalizedEntries().XObject.get(PDFName.of(name)) as PDFRef;

export const pictureOn = (doc: PDFDocument, page: number, name: string): PDFRawStream => doc.context.lookup(pictureRef(doc, page, name)) as PDFRawStream;
