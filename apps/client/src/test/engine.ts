////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas, DOMMatrix, GlobalFonts, ImageData, loadImage, Path2D, type Canvas } from '@napi-rs/canvas';
import fontkit from '@pdf-lib/fontkit';
import { degrees, PDFDocument } from 'pdf-lib';
import 'pdfjs-dist/build/pdf.worker.mjs';
import { vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, rgbToHex } from '../modules/document';
////////////////////////////////////////////////////////////////////////////////////////??

const FONTS = resolve(__dirname, '../../public/fonts');

/** The page has them from `documentFonts.css`. Without them a canvas measures with whatever the machine has, which is of the same widths on one and not on another. */
GlobalFonts.loadFontsFromDir(FONTS);

/** As the page's own kind of bytes: in jsdom, what node reads is not one, and the engine turns it away. */
const fontFile = async (name: string): Promise<Uint8Array> => Uint8Array.from(await readFile(resolve(FONTS, name)));

/** A canvas that draws, as the browser's does. */
export const canvasOf = (width: number, height: number): HTMLCanvasElement & Canvas => createCanvas(width, height) as unknown as HTMLCanvasElement & Canvas;

/**
 * What the engine needs of a browser and node lacks: a canvas that draws, pictures it can decode, and the editor's own
 * fonts where the page finds them. With it a test reads, pictures and writes real PDFs. `setup.ts` takes it away again.
 */
export const installEngine = (): void => {
  if (typeof document === 'undefined') vi.stubGlobal('document', { createElement: () => canvasOf(300, 150) });
  else {
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) =>
      tag === 'canvas' ? canvasOf(300, 150) : create(tag)) as typeof document.createElement);
  }
  vi.stubGlobal('Path2D', Path2D);
  vi.stubGlobal('DOMMatrix', DOMMatrix);
  vi.stubGlobal('ImageData', ImageData);
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => loadImage(Buffer.from(await blob.arrayBuffer())));
  vi.stubGlobal('fetch', async (address: string) => {
    const name = /^\/app\/fonts\/([\w-]+\.ttf)$/.exec(address)?.[1];
    return name ? new Response((await fontFile(name)) as BlobPart) : new Response(null, { status: 404 });
  });
};

const SIZE: [number, number] = [400, 300];

interface WrittenPage {
  size?: [number, number];
  rotate?: number;
  lines: [text: string, x: number, y: number, size?: number][];
}

/** A document with the editor's own font in it, and this written on its pages: each line at a place, counted from the bottom left. The font holds the letters that are used, as most do, or all it has. */
export const written = async (pages: readonly WrittenPage[], { wholeFont = false } = {}): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await fontFile('arimo-regular.ttf'), { subset: !wholeFont });
  for (const { size = SIZE, rotate = 0, lines } of pages) {
    const page = doc.addPage(size);
    if (rotate) page.setRotation(degrees(rotate));
    for (const [text, x, y, points = 12] of lines) page.drawText(text, { x, y, size: points, font });
  }
  return doc;
};

export const fileOf = (bytes: Uint8Array, name = 'letter.pdf'): File => new File([bytes as BlobPart], name, { type: 'application/pdf' });

/** What a PDF says and where, read back by pdf.js: each piece of text with its page, its place from the bottom left, and its size. */
export const readBack = async (bytes: Uint8Array): Promise<{ page: number; text: string; x: number; y: number; size: number }[]> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const found = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    for (const item of items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [a, b, , , x, y] = item.transform as number[];
      found.push({ page: n, text: item.str, x, y, size: Math.hypot(a, b) });
    }
  }
  await doc.destroy();
  return found;
};

/** The colour of a point of a page, counted from the top left, as it is drawn. */
export const drawnPage = async (bytes: Uint8Array, page = 1): Promise<{ at: (x: number, y: number) => string; width: number; height: number }> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const pdfPage = await doc.getPage(page);
  const viewport = pdfPage.getViewport({ scale: 1 });
  const canvas = canvasOf(Math.round(viewport.width), Math.round(viewport.height));
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pdfPage.render({ canvasContext: ctx, viewport }).promise;
  await doc.destroy();
  return {
    width: canvas.width,
    height: canvas.height,
    at: (x, y) => {
      const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
      return rgbToHex({ r, g, b });
    },
  };
};

/** Opens this document in the editor, and reads every page of it. */
export const openBytes = async (bytes: Uint8Array, name?: string): Promise<void> => {
  await openDocument.get().openFile(fileOf(bytes, name));
  await openDocument.get().ensureAllPageText();
};

/** The same for a document that is written first. */
export const openWritten = async (pages: readonly WrittenPage[], name?: string): Promise<Uint8Array> => {
  const bytes = await (await written(pages)).save();
  await openBytes(bytes, name);
  return bytes;
};

/** A browser that lets no page read what it drew, and answers with white. */
export const keepDrawingsSecret = (): void => {
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const canvas = create(tag) as HTMLCanvasElement;
    const context = canvas.getContext('2d')!;
    const read = context.getImageData.bind(context);
    canvas.getContext = (() =>
      Object.assign(context, {
        getImageData: (...where: Parameters<typeof read>) => {
          const image = read(...where);
          image.data.fill(255);
          return image;
        },
      })) as never;
    return canvas;
  }) as never);
};
