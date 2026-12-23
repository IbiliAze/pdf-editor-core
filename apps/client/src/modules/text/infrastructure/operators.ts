////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, type PDFPageProxy } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

export type Operators = Awaited<ReturnType<PDFPageProxy['getOperatorList']>>;

/** A font that has not come by then will not, as when the document was closed meanwhile. */
const LONGEST_WAIT_MS = 10_000;
/** What is kept for the whole document and not for one page. Fonts are, and most pictures are not. */
const SHARED = 'g_';

/**
 * How a page is drawn, with its fonts at hand in `page.commonObjs`. pdf.js names the fonts in the list of operators and
 * puts each there when the browser has loaded it, which may be later: asked for too soon, a font is as good as missing.
 */
export const operatorsOf = async (page: PDFPageProxy): Promise<Operators> => {
  const operators = await page.getOperatorList();
  const { fnArray, argsArray } = operators;
  const named = new Set((fnArray ?? []).flatMap((operator, i) => (operator === pdfjsLib.OPS.dependency ? (argsArray[i] as string[]) : [])));
  const loaded = [...named].filter(id => id.startsWith(SHARED)).map(id => new Promise<void>(resolve => void page.commonObjs.get(id, () => resolve())));
  if (!loaded.length) return operators;
  let giveUp: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(loaded),
    new Promise<void>(resolve => {
      giveUp = setTimeout(resolve, LONGEST_WAIT_MS);
    }),
  ]);
  clearTimeout(giveUp);
  return operators;
};
