////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CANVAS } from '@pdf-editor/tokens';
import { useEffect, useRef, type RefObject } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { drawPage, totalRotation, useDocument, type Page, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useFieldLooks } from './useFieldLooks';
////////////////////////////////////////////////////////////////////////////////////////??

const paintBlank = (canvas: HTMLCanvasElement, width: number, height: number): void => {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = CANVAS.page;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
};

/**
 * Draws the part of a page that is shown into the canvas at a zoom, and no more than that: a small part that is made as wide
 * as the desk would otherwise take a picture of the whole page too large for a browser to hold. It is drawn out of sight and copied in when it is done, so a page that is drawn
 * again never goes blank, and a drawing that a newer one has overtaken is thrown away.
 */
export const usePageCanvas = (page: Page, { x, y, w, h }: Rect, zoom: number): RefObject<HTMLCanvasElement | null> => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfjs = useDocument(s => (page.source.kind === 'pdf' ? s.sources[page.source.docId]?.pdfjs : undefined));
  const looks = useFieldLooks(
    page,
    useEditor(s => s.showFields),
  );

  useEffect(() => {
    const scale = zoom * (window.devicePixelRatio || 1);
    const { source } = page;
    const [width, height] = [Math.floor(w * scale), Math.floor(h * scale)];
    if (source.kind === 'blank') {
      if (canvasRef.current) paintBlank(canvasRef.current, width, height);
      return;
    }
    if (!pdfjs) return;
    let overtaken = false;
    const draw = async () => {
      const pdfPage = await pdfjs.getPage(source.pageIndex + 1);
      const viewport = pdfPage.getViewport({ scale, rotation: totalRotation(page), offsetX: -x * scale, offsetY: -y * scale });
      const hidden = document.createElement('canvas');
      hidden.width = width;
      hidden.height = height;
      const canvasContext = hidden.getContext('2d');
      if (!canvasContext) return;
      await drawPage(pdfjs, pdfPage, { canvasContext, viewport }, looks);
      const canvas = canvasRef.current;
      if (overtaken || !canvas) return;
      canvas.width = hidden.width;
      canvas.height = hidden.height;
      canvas.getContext('2d')?.drawImage(hidden, 0, 0);
    };
    // It fails when the document was closed under it, and then there is nothing to draw.
    draw().catch(() => undefined);
    return () => {
      overtaken = true;
    };
  }, [pdfjs, page, x, y, w, h, zoom, looks]);

  return canvasRef;
};
