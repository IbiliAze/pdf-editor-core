////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { detectFont, type PDFDocumentProxy, type PDFPageProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { withLetterEdges, type PlacedGlyph } from '../domain/letterEdges';
import type { RawItem } from '../domain/rawText';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readGlyphs } from './glyphs';
////////////////////////////////////////////////////////////////////////////////////////??

interface PdfTextStyle {
  ascent?: number;
  descent?: number;
  fontFamily?: string;
}

/** Without the glyphs it is only not known where in its piece a letter is. */
const glyphsOf = async (page: PDFPageProxy, doc: PDFDocumentProxy): Promise<PlacedGlyph[]> => {
  try {
    return await readGlyphs(page, await doc.getOptionalContentConfig());
  } catch {
    return [];
  }
};

/**
 * Pull every text item off a page in raw PDF space.
 *
 * The operator list is built first on purpose: pdf.js only publishes font
 * objects to `page.commonObjs` while building it, so without this the real
 * font names (and the embedded font bytes) are not available. The operator
 * list is cached by pdf.js, so the later render does not repeat the work. A page
 * whose list cannot be built is read all the same: the css family hint then
 * stands in for the name of the font.
 */
export async function extractRawItems(page: PDFPageProxy, doc: PDFDocumentProxy): Promise<RawItem[]> {
  const glyphs = await glyphsOf(page, doc);
  const textContent = await page.getTextContent();
  const items: RawItem[] = [];
  const nameCache = new Map<string, string>();

  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    if (!item.str.trim() || !item.width) continue;
    // Vertical writing mode (CJK) is not supported by the cover-and-redraw
    // approach; those runs stay read-only.
    if ((item as { vertical?: boolean }).vertical) continue;
    const fontHeight = item.height || Math.hypot(item.transform[2], item.transform[3]);
    if (!fontHeight) continue;

    const style: PdfTextStyle = textContent.styles?.[item.fontName] ?? {};
    let realName = nameCache.get(item.fontName) ?? '';
    if (!realName) {
      try {
        const fontData = page.commonObjs.get(item.fontName) as { name?: string } | null;
        realName = fontData?.name ?? '';
      } catch {
        // font object not published; the css family hint still applies
      }
      nameCache.set(item.fontName, realName);
    }

    items.push({
      str: item.str,
      transform: item.transform.slice(),
      width: item.width,
      fontHeight,
      ascent: style.ascent && style.ascent > 0 ? style.ascent : 0.8,
      descent: Math.min(Math.abs(style.descent ?? 0.2), 0.5) || 0.2,
      fontName: item.fontName,
      realName,
      font: detectFont(realName, style.fontFamily),
      hasEOL: !!item.hasEOL,
    });
  }
  return withLetterEdges(items, glyphs);
}
