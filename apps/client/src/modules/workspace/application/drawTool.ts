////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { normRect, type EditorElement, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { addElement } from './elements';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ToolBehaviour, ToolCtx } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

interface BoxTool<E extends EditorElement & Rect> {
  type: E['type'];
  make: (ctx: ToolCtx) => E;
  /** Where the box ends, when that is not where the pointer is. */
  end?: (el: E, ctx: ToolCtx) => { x: number; y: number };
  /** Whether it is large enough to have been meant. */
  meant: (width: number, height: number) => boolean;
  /** What is added in the end. The box the right way round when it is not given. */
  finish?: (el: E) => E;
  added?: (el: E) => void;
  select?: boolean;
}

/** A tool that draws a box: press, drag, let go. */
export const boxTool = <E extends EditorElement & Rect>({ type, make, end, meant, finish = normRect, added, select = false }: BoxTool<E>): ToolBehaviour => ({
  cursor: 'crosshair',
  draws: true,
  pointerDown: ctx => editor.set({ liveDraw: make(ctx) }),
  pointerMove: ctx => {
    const live = editor.get().liveDraw as E | null;
    if (live?.type !== type || live.pageId !== ctx.page.id) return;
    const { x, y } = end?.(live, ctx) ?? ctx.point;
    const drawn: E = { ...live, w: x - live.x, h: y - live.y };
    editor.set({ liveDraw: drawn });
  },
  pointerUp: () => {
    const live = editor.get().liveDraw as E | null;
    editor.set({ liveDraw: null });
    if (live?.type !== type || !meant(Math.abs(live.w), Math.abs(live.h))) return;
    const el = finish(live);
    addElement(el, { select });
    added?.(el);
  },
});

/** How a plain box moves, grows and turns with its page: the same for everything that is one. */
export const boxGeometry = <E extends EditorElement & Rect>() => ({
  bounds: ({ x, y, w, h }: E): Rect => ({ x, y, w, h }),
  move: (el: E, dx: number, dy: number): E => ({ ...el, x: el.x + dx, y: el.y + dy }),
  resize: (el: E, rect: Rect): E => ({ ...el, ...rect }),
  rotatePage: (el: E, turn: (p: { x: number; y: number }) => { x: number; y: number }): E => {
    const a = turn({ x: el.x, y: el.y });
    const b = turn({ x: el.x + el.w, y: el.y + el.h });
    return normRect({ ...el, x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
  },
});
