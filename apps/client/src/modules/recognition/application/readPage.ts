////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { totalRotation, type Line, type Page, type SourceDoc } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { turnedBack, type Drawn } from '../domain/drawn';
import type { Engine, Watched } from '../domain/engine';
import { leanOf } from '../domain/lean';
import { measured } from '../domain/measure';
import type { SeenLine } from '../domain/picture';
import { onPage, recognisedPage, sureOf, mayBeUpsideDown, withoutOwnText } from '../domain/reading';
import type { RecognisedPage } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawForReading } from '../infrastructure/drawForReading';
import { READING_DPI } from '../infrastructure/engine';
////////////////////////////////////////////////////////////////////////////////////////??

/** Enough to see how far the lines of a page lean, and drawn in no time. */
const GLANCE_DPI = 100;

/** Recognises the words of one page as it is turned now. `own` is the text that the page has already. */
export const readPage = async (
  engine: Engine,
  { pdfjs }: SourceDoc,
  page: Page,
  own: readonly Line[],
  { onProgress, signal }: Watched,
): Promise<RecognisedPage> => {
  const index = page.source.kind === 'pdf' ? page.source.pageIndex : 0;
  const pdfPage = await pdfjs.getPage(index + 1);
  const turn = totalRotation(page);
  const lean = leanOf((await drawForReading(pdfjs, pdfPage, { turn, lean: 0, dpi: GLANCE_DPI, signal })).picture);
  const drawn = await drawForReading(pdfjs, pdfPage, { turn, lean, dpi: READING_DPI, signal });

  /** What is kept of what was seen in a drawing: the lines of each way that they run, measured with those lines level. */
  const kept = (held: Drawn, seen: readonly SeenLine[]): RecognisedPage =>
    recognisedPage(
      [...new Set(seen.map(line => line.turn))].map(by => {
        const level = turnedBack(held, by);
        const lines = seen.filter(line => line.turn === by).map(line => onPage(measured(level.picture, line), level));
        return { turn: level.turn, lean, lines: withoutOwnText(lines, own, page, level) };
      }),
    );

  const seen = await engine.read(drawn.picture, { onProgress, signal });
  if (!mayBeUpsideDown(seen)) return kept(drawn, seen);
  const held = turnedBack(drawn, 180);
  const again = await engine.read(held.picture, { onProgress: () => undefined, signal });
  return sureOf(again) > sureOf(seen) ? kept(held, again) : kept(drawn, seen);
};
