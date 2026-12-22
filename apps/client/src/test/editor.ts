////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../modules/all';
import { openDocument, useDocument, type EditorElement, type Page, type Point } from '../modules/document';
import { editor, installContexts, useEditor } from '../modules/workspace';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../modules/workspace/application/pointer';
////////////////////////////////////////////////////////////////////////////////////////??

/** The whole editor as it is when it starts, with nothing open. */
export const freshEditor = (): void => {
  installContexts(CONTEXTS);
  openDocument.set(useDocument.getInitialState(), true);
  editor.set({ ...useEditor.getInitialState(), zoom: 1 }, true);
};

/** Pages with nothing on them and no file behind them, called `p1`, `p2` and so on. */
export const blankPages = (count: number, size: { width: number; height: number } = { width: 400, height: 300 }): Page[] =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, source: { kind: 'blank' }, intrinsicRotation: 0, rotation: 0, ...size }));

/** The editor with such pages open, and these elements on them. */
export const editorWith = (elements: EditorElement[] = [], pages = blankPages(1)): void => {
  freshEditor();
  openDocument.set({ pages, elements });
};

/** A pointer event at a place on a page that stands in the corner of the window. */
export const at = ({ x, y }: Point, more: { shiftKey?: boolean; metaKey?: boolean } = {}) => ({
  currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
  clientX: x,
  clientY: y,
  shiftKey: false,
  metaKey: false,
  ctrlKey: false,
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
  ...more,
});

/** Uses the tool in hand on a page: pressed at the first place, moved over the others, and let go. */
export const dragOver = (page: Page, [from, ...over]: Point[], more?: Parameters<typeof at>[1]): void => {
  pagePointerDown(at(from, more) as never, page, null);
  for (const point of over) pagePointerMove(at(point, more) as never, page, null);
  pagePointerUp(at(over.at(-1) ?? from, more) as never, page, null);
};

export const elements = (): EditorElement[] => openDocument.get().elements;
