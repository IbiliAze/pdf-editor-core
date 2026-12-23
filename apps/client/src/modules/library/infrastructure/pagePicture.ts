////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CANVAS } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { drawPage, totalRotation, windowOf, type FieldLooks, type Page, type PDFDocumentProxy, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** Twice as large as it is shown, for a screen that is that fine. It is a few kilobytes. */
const WIDTH = 96;
const HEIGHT = 128;
const QUALITY = 0.7;
const AS_IN_THE_FILE: FieldLooks = { hidden: [], answers: {} };

/**
 * A small picture of what is shown of a page, to know a document by in a list. What is marked to be removed is black in it: the document
 * itself is kept whole, so that the mark can be taken back, but the list is seen by whoever looks at the screen. Null when
 * the page cannot be drawn.
 */
export const pictureOf = async (
  page: Page,
  pdfjs: PDFDocumentProxy | undefined,
  hidden: readonly Rect[],
  looks: FieldLooks = AS_IN_THE_FILE,
): Promise<string | null> => {
  try {
    const shown = windowOf(page);
    const scale = Math.min(WIDTH / shown.w, HEIGHT / shown.h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(shown.w * scale));
    canvas.height = Math.max(1, Math.round(shown.h * scale));
    const canvasContext = canvas.getContext('2d');
    if (!canvasContext) return null;
    canvasContext.fillStyle = CANVAS.page;
    canvasContext.fillRect(0, 0, canvas.width, canvas.height);
    if (page.source.kind === 'pdf') {
      if (!pdfjs) return null;
      const pdfPage = await pdfjs.getPage(page.source.pageIndex + 1);
      const viewport = pdfPage.getViewport({ scale, rotation: totalRotation(page), offsetX: -shown.x * scale, offsetY: -shown.y * scale });
      await drawPage(pdfjs, pdfPage, { canvasContext, viewport }, looks);
    }
    canvasContext.fillStyle = CANVAS.redaction;
    for (const { x, y, w, h } of hidden) canvasContext.fillRect((x - shown.x) * scale, (y - shown.y) * scale, w * scale, h * scale);
    return canvas.toDataURL('image/jpeg', QUALITY);
  } catch {
    // The document was closed meanwhile, or is damaged. It is listed without a picture.
    return null;
  }
};
