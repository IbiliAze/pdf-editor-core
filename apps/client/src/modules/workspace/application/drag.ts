////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { boundsOf } from './elements';
import { kindOf } from './registry';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { resizedRect } from '../domain/resize';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ResizeHandle } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

interface Pointer {
  clientX: number;
  clientY: number;
}

interface Drag {
  ids: ReadonlySet<number>;
  startX: number;
  startY: number;
  /** The elements as they were when it began: each move starts from them, so nothing adds up. */
  base: EditorElement[];
  moved: boolean;
  resize?: { handle: ResizeHandle; from: Rect };
}

/** Nearer than this is a click with an unsteady hand. */
const THRESHOLD = 3;

let drag: Drag | null = null;

const begin = (pointer: Pointer, ids: readonly number[], resize?: Drag['resize']): void => {
  drag = { ids: new Set(ids), startX: pointer.clientX, startY: pointer.clientY, base: openDocument.get().elements, moved: false, resize };
};

export const beginMove = (pointer: Pointer, ids: readonly number[]): void => begin(pointer, ids);

export const beginResize = (pointer: Pointer, el: EditorElement, handle: ResizeHandle): void => {
  const from = boundsOf(el);
  if (from) begin(pointer, [el.id], { handle, from });
};

export const dragTo = (pointer: Pointer & { shiftKey: boolean }): void => {
  if (!drag) return;
  const { ids, base, resize } = drag;
  const px = pointer.clientX - drag.startX;
  const py = pointer.clientY - drag.startY;
  if (!drag.moved) {
    if (Math.abs(px) + Math.abs(py) < THRESHOLD) return;
    drag.moved = true;
    openDocument.get().pushHistory();
  }
  const { zoom } = editor.get();
  const dx = px / zoom;
  const dy = py / zoom;
  const change = (el: EditorElement): EditorElement => {
    const kind = kindOf(el);
    if (resize) return kind?.resize?.(el, resizedRect(resize.from, resize.handle, dx, dy, pointer.shiftKey || kind.inProportion === true)) ?? el;
    return kind?.move?.(el, dx, dy) ?? el;
  };
  openDocument.get().setNow(s => ({ ...s, elements: base.map(el => (ids.has(el.id) ? change(el) : el)) }));
};

export const endDrag = (): void => {
  drag = null;
};
