////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { detectFont, type PDFPageProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RawItem } from '../domain/rawText';
////////////////////////////////////////////////////////////////////////////////////////??

interface PdfTextStyle {
  ascent?: number;
  descent?: number;
  fontFamily?: string;
}

/**
 * Pull every text item off a page in raw PDF space.
 *
 * The operator list is built first on purpose: pdf.js only publishes font
 * objects to `page.commonObjs` while building it, so without this the real
 * font names (and the embedded font bytes) are not available. The operator
 * list is cached by pdf.js, so the later render does not repeat the work.
 */
export async function extractRawItems(page: PDFPageProxy): Promise<RawItem[]> {
  try {
    await page.getOperatorList();
  } catch {
    // Not fatal: we fall back to the css family hint for font matching.
  }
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
  return items;
}
