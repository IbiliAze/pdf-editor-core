////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, normRect, openDocument, type Page, type Point } from '../../document';
import { addElement, editor, type ToolBehaviour } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { offerComment } from './commenting';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LINE_MARK_COLORS, type LineMarkElement } from '../domain/elements';
import { wordsIn, type LineMarkKind } from '../domain/lineMarks';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a drag has to come to before it counts, where there are no words that it could have meant. */
const LEAST = 3;

let from: { pageId: string; at: Point } | null = null;

const markOf = (kind: LineMarkKind, page: Page, a: Point, b: Point): LineMarkElement | null => {
  const box = normRect({ ...a, w: b.x - a.x, h: b.y - a.y });
  const { rects, turn, isText } = wordsIn(openDocument.get().pageText[page.id], box);
  if (!isText && (box.w < LEAST || box.h < LEAST)) return null;
  return { id: nid(), type: 'linemark', pageId: page.id, kind, rects, color: LINE_MARK_COLORS[kind], ...(turn ? { turn } : {}) };
};

/** Draws a line under the words that are dragged over, or through them. Where the page has no words, as on a scan, it is as long as the drag. */
export const lineMarkTool = (kind: LineMarkKind): ToolBehaviour => ({
  cursor: 'text',
  draws: true,
  pointerDown: ({ page, point, event }) => {
    from = { pageId: page.id, at: point };
    event.preventDefault();
  },
  pointerMove: ({ page, point }) => {
    if (from?.pageId === page.id) editor.set({ liveDraw: markOf(kind, page, from.at, point) });
  },
  pointerUp: () => {
    const live = editor.get().liveDraw;
    from = null;
    editor.set({ liveDraw: null });
    if (live?.type !== 'linemark') return;
    addElement(live, { select: false });
    offerComment(live);
  },
});
