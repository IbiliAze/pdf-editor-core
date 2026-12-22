////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef, type RefObject } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { totalRotation, useDocument, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

const paintBlank = (canvas: HTMLCanvasElement, page: Page, scale: number): void => {
  canvas.width = Math.floor(page.width * scale);
  canvas.height = Math.floor(page.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
};

/**
 * Draws a page into the canvas at a zoom. It is drawn out of sight and copied in when it is done, so a page that is drawn
 * again never goes blank, and a drawing that a newer one has overtaken is thrown away.
 */
export const usePageCanvas = (page: Page, zoom: number): RefObject<HTMLCanvasElement | null> => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfjs = useDocument(s => (page.source.kind === 'pdf' ? s.sources[page.source.docId]?.pdfjs : undefined));

  useEffect(() => {
    const scale = zoom * (window.devicePixelRatio || 1);
    const { source } = page;
    if (source.kind === 'blank') {
      if (canvasRef.current) paintBlank(canvasRef.current, page, scale);
      return;
    }
    if (!pdfjs) return;
    let overtaken = false;
    const draw = async () => {
      const pdfPage = await pdfjs.getPage(source.pageIndex + 1);
      const viewport = pdfPage.getViewport({ scale, rotation: totalRotation(page) });
      const hidden = document.createElement('canvas');
      hidden.width = Math.floor(viewport.width);
      hidden.height = Math.floor(viewport.height);
      const canvasContext = hidden.getContext('2d');
      if (!canvasContext) return;
      await pdfPage.render({ canvasContext, viewport }).promise;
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
  }, [pdfjs, page, zoom]);

  return canvasRef;
};
