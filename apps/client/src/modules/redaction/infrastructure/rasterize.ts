////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { expectTheTruth, pdfjsLib, type Page } from '../../document';
import type { ExportState, Raster } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Above this many pixels a canvas starts failing on modest devices. */
const MAX_PIXELS = 30_000_000;

/**
 * Picture a page with its redactions painted out.
 *
 * `flattened` holds the page as it looks beneath the boxes. Everything under a
 * black box is destroyed by the picture itself: the output page carries pixels,
 * not content streams, so there is nothing to select, search or parse. What was
 * cropped off goes the same way: a picture of it would keep it. The cost
 * is that the rest of the page stops being selectable text.
 */
export async function rasterizePage(state: ExportState, page: Page, dpi: number, flattened: Uint8Array): Promise<Raster | null> {
  let scale = dpi / 72;
  while (page.width * scale * (page.height * scale) > MAX_PIXELS && scale > 1) {
    scale *= 0.75;
  }

  // pdf.js takes ownership of the buffer it is given.
  const doc = await pdfjsLib.getDocument({ data: flattened.slice() }).promise;
  try {
    const pdfPage = await doc.getPage(1);
    const viewport = pdfPage.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    expectTheTruth(ctx);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pdfPage.render({ canvasContext: ctx, viewport }).promise;

    ctx.fillStyle = '#000000';
    for (const el of state.elements) {
      if (el.pageId !== page.id || el.type !== 'redact') continue;
      // Rounded outwards: a part-covered pixel would keep a trace of what is under it.
      const left = Math.floor(Math.min(el.x, el.x + el.w) * scale);
      const top = Math.floor(Math.min(el.y, el.y + el.h) * scale);
      const right = Math.ceil(Math.max(el.x, el.x + el.w) * scale);
      const bottom = Math.ceil(Math.max(el.y, el.y + el.h) * scale);
      ctx.fillRect(left, top, right - left, bottom - top);
    }

    // What was cut off the page would still be in its picture, behind a window that anybody can open.
    if (page.crop) {
      const { x, y, w, h } = page.crop;
      const [left, top] = [Math.ceil(x * scale), Math.ceil(y * scale)];
      const [right, bottom] = [Math.floor((x + w) * scale), Math.floor((y + h) * scale)];
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, top);
      ctx.fillRect(0, bottom, canvas.width, canvas.height - bottom);
      ctx.fillRect(0, top, left, bottom - top);
      ctx.fillRect(right, top, canvas.width - right, bottom - top);
    }

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg' };
  } finally {
    await doc.destroy();
  }
}
