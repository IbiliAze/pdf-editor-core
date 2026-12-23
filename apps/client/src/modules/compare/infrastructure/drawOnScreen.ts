////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFDocumentProxy } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a browser holds of one picture, and a phone of several. */
const MOST_POINTS = 9_000_000;

/**
 * Draws a page into a canvas, so many points of the screen wide. It is drawn out of sight and copied in when it is done, so
 * that a page which is drawn again never goes blank.
 */
export const drawOnScreen = async (doc: PDFDocumentProxy, index: number, width: number, canvas: HTMLCanvasElement, signal: AbortSignal): Promise<void> => {
  const page = await doc.getPage(index + 1);
  if (signal.aborted) return;
  const { width: own, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(width / own, Math.sqrt(MOST_POINTS / (own * height))) });
  const hidden = document.createElement('canvas');
  [hidden.width, hidden.height] = [Math.max(1, Math.floor(viewport.width)), Math.max(1, Math.floor(viewport.height))];
  const canvasContext = hidden.getContext('2d');
  if (!canvasContext) return;
  const drawing = page.render({ canvasContext, viewport });
  const stop = (): void => drawing.cancel();
  signal.addEventListener('abort', stop);
  try {
    await drawing.promise;
    if (signal.aborted) return;
    [canvas.width, canvas.height] = [hidden.width, hidden.height];
    canvas.getContext('2d')?.drawImage(hidden, 0, 0);
  } finally {
    signal.removeEventListener('abort', stop);
    // A page that is scrolled past is given up in the middle, and what was made for it goes as well.
    [hidden.width, hidden.height] = [0, 0];
    page.cleanup();
  }
};
