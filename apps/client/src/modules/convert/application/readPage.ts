////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { windowOf, type Line, type Page } from '../../document';
import { splitRedacted } from '../../export';
import { inDrawOrder, kindOf, registry, type ExportState, type HiddenArea } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Piece } from '../domain/piece';
import { seenOfLine, seenOfWords } from '../domain/seen';
////////////////////////////////////////////////////////////////////////////////////////??

/** Further than any page reaches. */
const EVERYWHERE = { x: -1e9, y: -1e9, w: 2e9, h: 2e9 };

export interface PageSeen {
  pieces: Piece[];
  /** Something that was added or changed here lies partly under a redaction. Where in it each letter is is not certain, so none of it is told. */
  leftOut: boolean;
}

/**
 * The words of a page as somebody sees them now: what the page says, less what lies under a redaction, a white-out or a
 * change, with everything that was changed and added. Which feature brings which words is the registry's to know.
 */
export const readPage = (state: ExportState, page: Page, lines: readonly Line[], index: number, total: number): PageSeen => {
  const own = inDrawOrder(state.elements.filter(({ pageId }) => pageId === page.id));
  const lookup = { linesById: state.linesById, blocksById: state.blocksById, assets: state.assets, pages: state.pages, parts: state.parts };
  const window = windowOf(page);

  const redactions = own.flatMap((el): HiddenArea[] => {
    const kind = kindOf(el);
    const box = kind?.redacts ? kind.bounds?.(el, lookup) : null;
    return box ? [box] : [];
  });
  const covered = new Set(redactions.length ? splitRedacted(state, page.id).covered : []);
  const hidden = own.map(el => kindOf(el)?.hides?.(el, lookup) ?? []);
  /** All that lies over the page itself. */
  const over = { areas: [...redactions, ...hidden.flat()], window };

  const { pageWords } = registry();
  const pieces = lines.flatMap(line => seenOfLine(line, over));
  let leftOut = false;
  for (const { beneath, read } of pageWords)
    for (const words of read(state, page, index, total)) pieces.push(...seenOfWords(words, beneath ? over : { areas: [], window }));

  for (const [i, el] of own.entries()) {
    const kind = kindOf(el);
    const words = kind?.words?.(el, lookup) ?? [];
    if (!words.length) continue;
    const box = kind?.bounds?.(el, lookup) ?? undefined;
    const isTouched = covered.has(el) && words.some(row => !seenOfWords({ within: box, ...row }, { areas: redactions, window: EVERYWHERE }).length);
    if (isTouched) leftOut = true;
    else pieces.push(...words.flatMap(({ within: _uncertain, ...row }) => seenOfWords(row, { areas: hidden.slice(i + 1).flat(), window })));
  }
  return { pieces, leftOut };
};
