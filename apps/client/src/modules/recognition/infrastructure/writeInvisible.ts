////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  beginText,
  endText,
  PDFName,
  popGraphicsState,
  pushGraphicsState,
  setCharacterSqueeze,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  TextRenderingMode,
  type PDFOperator,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, windowOf } from '../../document';
import { sanitizeForFont } from '../../export';
import { kindOf, type ExportCtx, type ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { recognisedOn, STAND_IN, textOf } from '../domain/recognised';
import { visibleWords } from '../domain/visible';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Writes what was recognised on a page into the file as text that is not drawn, each word over its own picture, so that it
 * can be selected, searched and copied in any reader. A page that became a picture for a redaction gets none of it: what
 * was taken out of the picture would be in the words.
 */
export const writeInvisible = async ({ pictured }: ExportRun, ctx: ExportCtx): Promise<void> => {
  const { modelPage, out, page, state, toPdf } = ctx;
  const read = pictured.has(modelPage.id) ? undefined : recognisedOn(modelPage, state.parts);
  if (!read?.runs.length) return;

  const areas = state.elements.flatMap(el => (el.pageId === modelPage.id ? (kindOf(el)?.hides?.(el, state) ?? []) : []));
  // No sample is given with it: a letter that it lacks is missed by nobody who looks at the page.
  const font = await ctx.embedFont(STAND_IN);
  const spaceWidth = font.widthOfTextAtSize(' ', 1);
  const name = page.node.newFontDictionary('Recognised', font.ref);

  const written: PDFOperator[] = [];
  for (const line of textOf(modelPage, read).lines) {
    const size = line.fontHeight;
    const words = visibleWords(line, areas, windowOf(modelPage));
    // Each word stands level over the middle of its picture, and the next one a little higher or lower. Written along a line
    // that leans, a word comes apart in some readers wherever its letters are half a point higher than its first.
    const level = { angle: Math.round(line.angle / 90) * 90 };
    written.push(setFontAndSize(name, size));
    for (const [i, { str, x, extent }] of words.entries()) {
      const text = sanitizeForFont(str.trim(), font);
      const [width, natural] = [extent.right - x, font.widthOfTextAtSize(text, size)];
      if (!natural || width <= 0) continue;
      const middle = framePoint(line, x + width / 2, line.baseline);
      const place = (u: number, v: number): [number, number] => {
        const { x: across, y: down } = framePoint(level, u, v);
        return toPdf(middle.x + across, middle.y + down);
      };
      const [origin, along, up] = [place(-width / 2, 0), place(1 - width / 2, 0), place(-width / 2, -1)];
      written.push(
        setTextMatrix(along[0] - origin[0], along[1] - origin[1], up[0] - origin[0], up[1] - origin[1], ...origin),
        setCharacterSqueeze((width / natural) * 100),
        showText(font.encodeText(text)),
      );
      // Up to the next word, or whoever copies the line gets one long word.
      const gap = i < words.length - 1 ? words[i + 1].x - extent.right : 0;
      written.push(setCharacterSqueeze((Math.max(gap, size / 20) / (spaceWidth * size)) * 100), showText(font.encodeText(' ')));
    }
  }
  const operators = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible), ...written, endText(), popGraphicsState()];
  // Before the rest, and in a list of its own: two pages of a file may share one, and the other has other words.
  const { Contents } = page.node.normalizedEntries();
  page.node.set(PDFName.of('Contents'), out.context.obj([out.context.register(out.context.contentStream(operators)), ...(Contents?.asArray() ?? [])]));
};
