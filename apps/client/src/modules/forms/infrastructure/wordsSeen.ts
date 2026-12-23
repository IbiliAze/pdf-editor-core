////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rotateRectForPage, windowOf, type Page, type Rect } from '../../document';
import { splitRedacted } from '../../export';
import { inDrawOrder, kindOf, type ExportState, type Words } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isTold, piecesOf, type Row, type Said } from '../domain/beside';
import type { FieldElement, Heard } from '../domain/fieldElement';
import { isHidden, NOTHING_OVER, type Over } from '../domain/hidden';
////////////////////////////////////////////////////////////////////////////////////////??

/** The share of the size of type that stands over the line it is written on. */
const ABOVE_LINE = 0.8;

const rowOf = ({ text, x, width, baseline, size, angle = 0 }: Words): Row => ({
  spans: [{ str: text, x, width }],
  top: baseline - size * ABOVE_LINE,
  height: size,
  fontHeight: size,
  angle,
});

/** Everything on a page that lies over its own words, and over what was put there: for each of these, what comes after it. */
const layersOf = (state: ExportState, page: Pick<Page, 'id'>) => {
  const own = inDrawOrder(state.elements.filter(({ pageId }) => pageId === page.id));
  const removed = own.flatMap(el => {
    const kind = kindOf(el);
    const box = kind?.redacts ? kind.bounds?.(el, state) : null;
    return box ? [box] : [];
  });
  const covers = own.map(el => kindOf(el)?.hides?.(el, state) ?? []);
  return { own, over: { removed, covers: covers.flat() } satisfies Over, after: (i: number) => covers.slice(i + 1).flat() };
};

/** The words that somebody added to a page or changed on it, where nothing lies over them. */
const wordsAdded = (state: ExportState, page: Page): Said[] => {
  const shown = windowOf(page);
  const { own, over, after } = layersOf(state, page);
  const beneath = new Set(over.removed.length ? splitRedacted(state, page.id).covered : []);
  return own.flatMap((el, i) => {
    const above = { removed: beneath.has(el) ? over.removed : [], covers: after(i) };
    return (kindOf(el)?.words?.(el, state) ?? []).flatMap(words => {
      const row = rowOf(words);
      // Where in its box a row stands is not always certain, so whatever covers part of the box may cover it.
      const { x, y, w, h } = words.within ?? { x: words.x, y: row.top, w: words.width, h: row.height };
      if (isHidden({ x, y, w, h }, above, row)) return [];
      return piecesOf(row, NOTHING_OVER, shown).map(said => ({ ...said, isAdded: true as const }));
    });
  });
};

/**
 * The words of a page as somebody sees them now, in the pieces that stand together: what the page says, less what lies
 * under something or outside the part that is shown, with what was changed and added. Answers in fields are none of them:
 * they say nothing of what a field is for.
 */
export const wordsSeen = (state: ExportState, page: Page): Said[] => {
  const { over } = layersOf(state, page);
  const lines = Object.values(state.linesById).filter(({ pageId }) => pageId === page.id);
  return [...lines.flatMap(line => piecesOf(line, over, windowOf(page))), ...wordsAdded(state, page)];
};

/**
 * Where words stand now that a field took from a page. Those of its own page were turned along with it, and those of another
 * page are turned here. Where it is not known how that page was turned at the time, they may be in any of four places.
 */
const placesOf = ({ at, pageId, turn }: Heard, { rotation, width, height }: Page): Rect[] => {
  if (!pageId) return [at];
  const turns = turn === undefined ? [0, 90, 180, 270] : [rotation - turn];
  return turns.map(by => (by % 180 ? rotateRectForPage(at, by, height, width) : rotateRectForPage(at, by, width, height)));
};

const isWithin = (at: Rect, area: Rect): boolean => at.x >= area.x && at.y >= area.y && at.x + at.w <= area.x + area.w && at.y + at.h <= area.y + area.h;

/**
 * Whether words that a field took from a page are not to be seen on it any more. The name of a field would tell them in the
 * file: it is written there as plain letters, whatever became of the page.
 */
export const isUnseen = (heard: Heard, { pageId: own }: Pick<FieldElement, 'pageId'>, state: ExportState): boolean => {
  const { words, isAdded, pageId = own } = heard;
  const page = state.pages.find(({ id }) => id === pageId);
  if (!page) return true;
  if (!isAdded) {
    const { crop } = page;
    const { over } = layersOf(state, page);
    const places = placesOf(heard, page);
    // What is removed is not told because the same words stand elsewhere too.
    if (places.some(place => isHidden(place, { ...over, covers: [] }))) return true;
    if (!places.some(place => isHidden(place, over) || (crop && !isWithin(place, crop)))) return false;
  }
  return words === undefined || !isTold(words, wordsSeen(state, page));
};
