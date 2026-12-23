////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { DEG, pdfjsLib, type PDFDocumentProxy, type PDFPageProxy } from '../../document';
import { breathe } from '../../export';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Drawn } from '../domain/drawn';
import type { Hold } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////////??

const POINTS_PER_INCH = 72;
/** A page of A3 at 250 dots to the inch. More is no help to the engine, and a phone has no room for it. */
const MOST_PIXELS = 12_000_000;
/** So many points are read back from the canvas at once. The window is free in between. */
const BAND = 1_000_000;

export interface HowToDraw extends Hold {
  dpi: number;
  signal: AbortSignal;
}

/** The box around a page that is turned back by the lean of its lines. */
const levelled = (width: number, height: number, lean: number) => {
  const [cos, sin] = [Math.cos(lean * DEG), Math.sin(lean * DEG)];
  const corners = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ].map(([x, y]) => [x * cos + y * sin, y * cos - x * sin]);
  const [us, vs] = [corners.map(([u]) => u), corners.map(([, v]) => v)];
  const [left, top] = [Math.min(...us), Math.min(...vs)];
  return { cos, sin, left, top, w: Math.max(...us) - left, h: Math.max(...vs) - top };
};

/** Shades of grey, as the eye weighs the colours. */
const greyOf = async (canvas: CanvasRenderingContext2D, width: number, height: number, signal: AbortSignal): Promise<Uint8Array> => {
  const grey = new Uint8Array(width * height);
  const rows = Math.max(1, Math.floor(BAND / width));
  for (let y = 0; y < height; y += rows) {
    const { data } = canvas.getImageData(0, y, width, Math.min(rows, height - y));
    for (let from = 0, to = y * width; from < data.length; from += 4, to += 1) grey[to] = (data[from] * 77 + data[from + 1] * 150 + data[from + 2] * 29) >> 8;
    await breathe();
    signal.throwIfAborted();
  }
  return grey;
};

/** The layers of a file as they are on the screen, for a page that is drawn as if for paper, where others may show. */
const layersAsSeen = async (doc: PDFDocumentProxy) => {
  const [seen, onPaper] = await Promise.all([doc.getOptionalContentConfig({ intent: 'display' }), doc.getOptionalContentConfig({ intent: 'print' })]);
  for (const [id, { visible }] of Object.entries<{ visible: boolean }>(seen.getGroups() ?? {})) onPaper.setVisibility(id, visible, false);
  return onPaper;
};

/**
 * Draws a page of a file for the engine, and for the measuring of its words. It is the page as it came: what was added here
 * is no part of it, and what covers something hides nothing from Find.
 */
export const drawForReading = async (doc: PDFDocumentProxy, page: PDFPageProxy, { turn, lean, dpi, signal }: HowToDraw): Promise<Drawn> => {
  const { width, height } = page.getViewport({ scale: 1, rotation: turn });
  const { cos, sin, left, top, w, h } = levelled(width, height, lean);
  const scale = Math.min(dpi / POINTS_PER_INCH, Math.sqrt(MOST_PIXELS / (w * h)));
  const canvas = document.createElement('canvas');
  try {
    canvas.width = Math.max(1, Math.ceil(w * scale));
    canvas.height = Math.max(1, Math.ceil(h * scale));
    const canvasContext = canvas.getContext('2d', { willReadFrequently: true });
    if (!canvasContext) throw new Error('This browser has no room to draw the page.');
    const drawing = page.render({
      canvasContext,
      viewport: page.getViewport({ scale, rotation: turn }),
      transform: [cos, -sin, sin, cos, -left * scale, -top * scale],
      background: '#ffffff',
      annotationMode: pdfjsLib.AnnotationMode.DISABLE,
      // As if it were for paper, because a browser draws nothing for the screen in a tab that nobody looks at, and somebody
      // who waits for a hundred pages looks elsewhere.
      intent: 'print',
      optionalContentConfigPromise: layersAsSeen(doc),
    });
    const stop = (): void => drawing.cancel();
    signal.addEventListener('abort', stop);
    try {
      await drawing.promise;
    } finally {
      signal.removeEventListener('abort', stop);
    }
    signal.throwIfAborted();
    const grey = await greyOf(canvasContext, canvas.width, canvas.height, signal);
    return { picture: { width: canvas.width, height: canvas.height, grey }, turn, lean, width, height, scale: 1 / scale, left, top };
  } finally {
    // Safari keeps the memory of a canvas until it is small.
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
};
