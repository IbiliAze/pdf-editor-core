////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Finer than any reader draws, and short in the file. */
const rounded = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * Gives each page that was cropped its window. It comes last, when everything is in its place on the whole page: a crop box
 * says what is shown and moves nothing. A page that became a picture is the whole page as well, and gets the same window.
 */
export const writeCrop = async ({ pages }: Pick<ExportRun, 'pages'>): Promise<void> => {
  for (const { page, modelPage, rectToPdf } of pages) {
    if (!modelPage.crop) continue;
    const { x, y, w, h } = modelPage.crop;
    const box = rectToPdf(x, y, w, h);
    page.setCropBox(rounded(box.x), rounded(box.y), rounded(box.width), rounded(box.height));
  }
};
