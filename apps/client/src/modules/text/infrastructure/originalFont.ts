////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line } from '../../document';
import type { ExportCtx, OriginalFont } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { operatorsOf } from './operators';
////////////////////////////////////////////////////////////////////////////////////////??

/** What pdf.js keeps of a font when it is asked for `fontExtraProperties`. */
interface PdfJsFont {
  data?: Uint8Array | ArrayBuffer;
}

/** Fewer bytes than this are not a font. */
const SMALLEST_FONT = 64;

const cache = new Map<string, Promise<Uint8Array | null>>();

const read = async (ctx: ExportCtx, docId: string, pageIndex: number, fontName: string): Promise<Uint8Array | null> => {
  try {
    const page = await ctx.state.sources[docId].pdfjs.getPage(pageIndex + 1);
    // pdf.js publishes fonts only when it has built the list of operators.
    await operatorsOf(page);
    const { data } = (page.commonObjs.get(fontName) as PdfJsFont | null) ?? {};
    const bytes = data && (data instanceof Uint8Array ? data : new Uint8Array(data));
    return bytes && bytes.length > SMALLEST_FONT ? bytes : null;
  } catch {
    return null;
  }
};

/**
 * The font the PDF set a run in, so that changed text looks like the rest. pdf.js makes a font file of every embedded font
 * for the browser, and those are the bytes. Often they hold only the characters the document used, so whether they can
 * draw a given text is for whoever draws it to find out.
 */
export const originalFont = (ctx: ExportCtx, line: Line): OriginalFont | undefined => {
  const { source } = ctx.modelPage;
  if (source.kind !== 'pdf' || !line.fontName) return undefined;
  const { docId, pageIndex } = source;
  const key = `${docId}:${pageIndex}:${line.fontName}`;
  const load = () => {
    const known = cache.get(key) ?? read(ctx, docId, pageIndex, line.fontName);
    cache.set(key, known);
    return known;
  };
  return { key, load };
};

export const forgetFonts = (): void => cache.clear();
