////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { normRect, openDocument, rectsOverlap, type Point } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { boundsOf } from './elements';
import { kindOf } from './registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ToolBehaviour } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** A smaller box is a click. */
const MIN_DRAG = 2;

let marquee: { pageId: string; origin: Point; base: number[] } | null = null;

/** Drags a box over empty page and selects what it touches. What a press on an element does is the page's own. */
export const selectTool: ToolBehaviour = {
  cursor: 'default',
  pointerDown: ({ page, point, event }) => {
    const base = event.shiftKey || event.metaKey || event.ctrlKey ? editor.get().selectedIds : [];
    marquee = { pageId: page.id, origin: point, base };
    editor.set({ selectedIds: base, marquee: { ...point, w: 0, h: 0 } });
  },
  pointerMove: ({ page, point }) => {
    if (marquee?.pageId !== page.id) return;
    const { x, y } = marquee.origin;
    editor.set({ marquee: normRect({ x, y, w: point.x - x, h: point.y - y }) });
  },
  pointerUp: () => {
    const from = marquee;
    const rect = editor.get().marquee;
    marquee = null;
    editor.set({ marquee: null });
    if (!from || !rect || (rect.w < MIN_DRAG && rect.h < MIN_DRAG)) return;
    const hits = openDocument.get().elements.filter(el => {
      const box = el.pageId === from.pageId && !kindOf(el)?.pinned ? boundsOf(el) : null;
      return box && rectsOverlap(box, rect);
    });
    editor.set({ selectedIds: [...new Set([...from.base, ...hits.map(el => el.id)])] });
  },
};
