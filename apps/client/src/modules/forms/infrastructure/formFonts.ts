////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { StandardFonts, type PDFFont } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

export const helvetica = (page: ExportCtx): Promise<PDFFont> => page.once('font:form', () => page.out.embedFont(StandardFonts.Helvetica));

/** The signs that a reader draws a tick with. */
export const dingbats = (page: ExportCtx): Promise<PDFFont> => page.once('font:ticks', () => page.out.embedFont(StandardFonts.ZapfDingbats));

/** Helvetica, as forms are set, unless it has no way to write some of the text. */
export const fontFor = async (page: ExportCtx, text: string): Promise<PDFFont> => {
  const font = await helvetica(page);
  try {
    font.encodeText(text.replace(/\s/g, ' '));
    return font;
  } catch {
    return page.embedFont({ family: 'Arimo', bold: false, italic: false }, text);
  }
};
