////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, type PDFFont } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rotatePointForPage } from '../../document';
import { colorOf } from '../../export';
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
import { layStamp, runsOf, stampFonts } from '../domain/stamp';
////////////////////////////////////////////////////////////////////////////////////////??

/** The fonts that these letters need, with what each of them has. No other is put into the file. */
const fontsWith = async (el: StampElement, letters: string, ctx: ExportCtx): Promise<Map<PDFFont, ReadonlySet<number>>> => {
  const fonts = new Map<PDFFont, ReadonlySet<number>>();
  let missing = [...letters];
  for (const spec of stampFonts(el.font)) {
    if (!missing.length) break;
    const font = await ctx.embedFont(spec);
    const has = new Set(font.getCharacterSet());
    fonts.set(font, has);
    missing = missing.filter(letter => !has.has(letter.codePointAt(0)!));
  }
  return fonts;
};

/** Its frame and its words as the screen has them, turned round their middle as far as it was turned with its page. */
export const drawStamp = async (el: StampElement, ctx: ExportCtx): Promise<void> => {
  const fonts = await fontsWith(el, el.text + (el.date ?? ''), ctx);
  const runsIn = (text: string) => runsOf(text, [...fonts.keys()], (font, letter) => fonts.get(font)!.has(letter.codePointAt(0)!));
  const widthOf = (text: string, size: number) => runsIn(text).reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, size), 0);
  const { w, h, frame, stroke, lines } = layStamp(el, widthOf);

  const turn = el.turn ?? 0;
  const [across, down] = turn % 180 ? [h, w] : [w, h];
  /** From the corner of the stamp when it is upright to a place in the file. */
  const place = (x: number, y: number) => {
    const turned = rotatePointForPage({ x, y }, turn, w, h);
    const [px, py] = ctx.toPdf(el.x - across / 2 + turned.x, el.y - down / 2 + turned.y);
    return { x: px, y: py };
  };
  const color = colorOf(el.color);
  const rotate = degrees(ctx.totalRotation - turn);

  ctx.page.drawSvgPath(frame, { ...place(0, 0), rotate, scale: 1 / ctx.unit, borderColor: color, borderWidth: stroke });
  for (const line of lines) {
    let { x } = line;
    for (const { text, font } of runsIn(line.text)) {
      ctx.page.drawText(text, { ...place(x, line.baseline), size: line.size / ctx.unit, font, color, rotate });
      x += font.widthOfTextAtSize(text, line.size);
    }
  }
};
