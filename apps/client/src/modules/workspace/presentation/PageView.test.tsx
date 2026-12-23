////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { canvasOf, fileOf, installEngine, written } from '../../../test/engine';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type EditorElement } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useWindowEvents } from './useWindowEvents';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageView from './PageView';
////////////////////////////////////////////////////////////////////////////////////////??

/** With the select tool in hand, unless a test takes another. */
const open = (elements: EditorElement[] = [], pages = blankPages(1)) => {
  editorWith(elements, pages);
  editor.set({ tool: 'select' });
};

const box = (id: number, x: number) => element({ id, type: 'whiteout', pageId: 'p1', x, y: 10, w: 40, h: 40 });

/** The first page as it stands in the editor, with what the window listens for. */
const FirstPage = () => {
  useWindowEvents();
  const page = useDocument(s => s.pages[0]);
  return <PageView page={page} index={0} />;
};

const show = () => {
  const { container } = renderApp(<FirstPage />);
  const overlay = container.querySelector<HTMLElement>('[data-tool]')!;
  return {
    overlay,
    canvas: container.querySelector('canvas')!,
    marked: () => container.querySelectorAll('[data-selected]'),
    handles: () => [...container.querySelectorAll<HTMLElement>('[data-handle]')],
    /** Elements lie on the page in the order they were added, each with its handles after it. */
    onPage: (n: number) => [...overlay.children].filter(node => !node.matches('[data-handle]'))[n],
  };
};

const press = (node: Element, clientX: number, clientY: number, keys = {}) => fireEvent.pointerDown(node, { clientX, clientY, ...keys });
const dragBy = (node: Element, [x, y]: [number, number], [dx, dy]: [number, number]) => {
  press(node, x, y);
  fireEvent.pointerMove(node, { clientX: x + dx, clientY: y + dy });
  fireEvent.pointerUp(node, { clientX: x + dx, clientY: y + dy });
};

describe('what is on a page', () => {
  it('is selected by a press, added to with Shift, and taken out again the same way', () => {
    open([box(1, 10), box(2, 100)]);
    const { onPage, marked } = show();
    press(onPage(0), 20, 20);
    fireEvent.pointerUp(window);
    expect(editor.get().selectedIds).toEqual([1]);
    press(onPage(1), 110, 20, { shiftKey: true });
    fireEvent.pointerUp(window);
    expect(editor.get().selectedIds).toEqual([1, 2]);
    expect(marked()).toHaveLength(2);
    press(onPage(0), 20, 20, { metaKey: true });
    fireEvent.pointerUp(window);
    expect(editor.get().selectedIds).toEqual([2]);
  });

  it('moves with all that is selected, and is one step to take back', () => {
    open([box(1, 10), box(2, 100)]);
    editor.set({ selectedIds: [1, 2] });
    const { onPage } = show();
    dragBy(onPage(0), [20, 20], [30, 15]);
    expect(elements()).toMatchObject([
      { x: 40, y: 25 },
      { x: 130, y: 25 },
    ]);
    fireEvent.pointerMove(window, { clientX: 300, clientY: 300 });
    expect(elements()[0]).toMatchObject({ x: 40, y: 25 });
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(elements()).toMatchObject([
      { x: 10, y: 10 },
      { x: 100, y: 10 },
    ]);
  });

  it('grows from any side by its handles, which only what can grow has', () => {
    open([
      box(1, 10),
      element({
        id: 2,
        type: 'path',
        pageId: 'p1',
        points: [
          { x: 200, y: 200 },
          { x: 220, y: 220 },
        ],
        color: '#111827',
        width: 2,
      }),
    ]);
    editor.set({ selectedIds: [1] });
    const { handles } = show();
    expect(handles().map(handle => handle.dataset.handle)).toEqual(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']);
    const corner = handles().find(handle => handle.dataset.handle === 'se')!;
    expect(corner).toHaveStyle({ left: '50px', top: '50px' });
    dragBy(corner, [50, 50], [20, 10]);
    expect(elements()[0]).toMatchObject({ x: 10, y: 10, w: 60, h: 50 });
    act(() => editor.set({ selectedIds: [2] }));
    expect(handles()).toHaveLength(0);
  });

  it('has fewer handles where all of them would cover it, as on a tick box, so that it can still be dragged', () => {
    const sized = (id: number, w: number, h: number) => element({ id, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w, h });
    open([sized(1, 14, 14), sized(2, 180, 12), sized(3, 12, 180), sized(4, 180, 22)]);
    const { handles } = show();
    const handlesOf = (id: number) => {
      act(() => editor.set({ selectedIds: [id] }));
      return handles().map(handle => handle.dataset.handle);
    };
    expect([1, 2, 3].map(handlesOf)).toEqual([['se'], ['w', 'se'], ['n', 'se']]);
    expect(handlesOf(4)).toHaveLength(8);
    act(() => editor.set({ zoom: 2, selectedIds: [1] }));
    expect(handles()).toHaveLength(8);
  });

  it('stays where it is when it belongs to the text of the page', () => {
    open([element({ id: 1, type: 'edit', pageId: 'p1', lineId: 'gone', text: 'New' }), box(2, 100)]);
    editor.set({ selectedIds: [1, 2] });
    const { onPage } = show();
    dragBy(onPage(0), [110, 20], [30, 0]);
    expect(elements()).toMatchObject([
      { id: 1, text: 'New' },
      { id: 2, x: 130 },
    ]);
  });

  it('opens on a double click when there is something to open', () => {
    const font = { family: 'Arimo', bold: false, italic: false };
    open([element({ id: 1, type: 'text', pageId: 'p1', x: 10, y: 10, w: 100, text: 'Hello', size: 12, color: '#111827', font }), box(2, 200)]);
    const { onPage } = show();
    fireEvent.doubleClick(onPage(1));
    expect(editor.get().session).toBeNull();
    fireEvent.doubleClick(screen.getByText('Hello'));
    expect(editor.get()).toMatchObject({ selectedIds: [1], session: { kind: 'element', id: 1 } });
  });

  it('is left alone by a tool that is there for something else', () => {
    open([box(1, 10)]);
    editor.set({ tool: 'rect' });
    const { onPage } = show();
    press(onPage(0), 20, 20);
    expect(editor.get().selectedIds).toEqual([]);
    expect(editor.get().liveDraw).toMatchObject({ x: 20, y: 20 });
  });

  it('is not drawn when no context knows what it is', () => {
    open([element({ id: 1, type: 'unheard-of', pageId: 'p1' })]);
    expect(show().overlay.children).toHaveLength(0);
  });
});

describe('a tool that draws a box', () => {
  it('shows it as it is drawn, and adds it the right way round whichever way it was drawn', () => {
    open();
    editor.set({ tool: 'whiteout', zoom: 2 });
    const { overlay } = show();
    expect(overlay).toHaveAttribute('data-draws', 'true');
    press(overlay, 200, 160);
    fireEvent.pointerMove(overlay, { clientX: 100, clientY: 100 });
    expect(overlay.children).toHaveLength(1);
    expect(elements()).toEqual([]);
    fireEvent.pointerUp(overlay, { clientX: 100, clientY: 100 });
    expect(elements()).toMatchObject([{ type: 'whiteout', x: 50, y: 50, w: 50, h: 30 }]);
    expect(editor.get().liveDraw).toBeNull();
  });

  it('keeps what was drawn when the pointer leaves the page, and adds nothing for a click', () => {
    open();
    editor.set({ tool: 'whiteout' });
    const { overlay } = show();
    press(overlay, 10, 10);
    fireEvent.pointerUp(overlay, { clientX: 10, clientY: 10 });
    expect(elements()).toEqual([]);
    fireEvent.pointerMove(overlay, { clientX: 90, clientY: 90 });
    expect(editor.get().liveDraw).toBeNull();
    press(overlay, 10, 10);
    fireEvent.pointerMove(overlay, { clientX: 90, clientY: 60 });
    fireEvent.pointerLeave(overlay, { clientX: 90, clientY: 60 });
    expect(elements()).toMatchObject([{ x: 10, y: 10, w: 80, h: 50 }]);
  });
});

it('shows the box that selects, and selects what it touches', () => {
  open([box(1, 10), box(2, 100)]);
  const { overlay } = show();
  press(overlay, 5, 5);
  fireEvent.pointerMove(overlay, { clientX: 60, clientY: 60 });
  expect(overlay.lastElementChild).toHaveStyle({ left: '5px', top: '5px', width: '55px', height: '55px' });
  fireEvent.pointerUp(overlay, { clientX: 60, clientY: 60 });
  expect(editor.get()).toMatchObject({ selectedIds: [1], marquee: null });
});

describe('the picture of a page', () => {
  /** The canvas on the page is jsdom's, and draws nothing. This is what is copied into it. */
  const drawnOn = (canvas: HTMLCanvasElement) => {
    const copied: { width: number; height: number }[] = [];
    const filled: number[][] = [];
    const drawing = {
      drawImage: (from: HTMLCanvasElement) => copied.push({ width: from.width, height: from.height }),
      fillRect: (...at: number[]) => filled.push(at),
    };
    canvas.getContext = (() => drawing) as never;
    return { copied, filled };
  };

  it('is drawn at the size it is seen at, sharp on a dense screen, and again when that changes', async () => {
    open();
    installEngine();
    vi.stubGlobal('devicePixelRatio', 2);
    await openDocument.get().openFile(fileOf(await (await written([{ lines: [['Hello', 40, 200]] }])).save()));
    // The canvas on the page is an element. The one that is drawn on out of sight has to draw.
    const isOnPage = () => document.querySelector('canvas') !== null;
    vi.mocked(document.createElement).mockImplementation(((tag: string) =>
      tag === 'canvas' && isOnPage() ? canvasOf(1, 1) : Document.prototype.createElement.call(document, tag)) as typeof document.createElement);
    const { canvas } = show();
    const { copied } = drawnOn(canvas);
    await waitFor(() => expect(copied).toEqual([{ width: 800, height: 600 }]));
    expect(canvas).toHaveStyle({ width: '400px', height: '300px' });
    act(() => editor.set({ zoom: 1.5 }));
    await waitFor(() => expect(copied.at(-1)).toEqual({ width: 1200, height: 900 }));
  });

  it('of a blank page is white paper', () => {
    open();
    const { canvas } = show();
    const { filled } = drawnOn(canvas);
    act(() => editor.set({ zoom: 2 }));
    expect(filled).toEqual([[0, 0, 800, 600]]);
  });

  it('is left as it is when its file is gone, or closes while it is drawn', async () => {
    open([], [{ ...blankPages(1)[0], source: { kind: 'pdf', docId: 'd1', pageIndex: 0 } }]);
    const { canvas } = show();
    const { copied } = drawnOn(canvas);
    const getPage = vi.fn(async () => Promise.reject(new Error('closed')));
    act(() =>
      openDocument.set({ sources: { d1: { id: 'd1', name: 'd', bytes: new ArrayBuffer(0), pdfjs: { getPage } as never, pageCount: 1, encrypted: false } } }),
    );
    await waitFor(() => expect(getPage).toHaveBeenCalledWith(1));
    expect(copied).toEqual([]);
  });
});

it('is read when it first comes near the window, and only then', () => {
  let near: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: typeof near) {
        near = tell;
      }
      observe(): void {}
      disconnect = disconnect;
    },
  );
  open();
  const ensurePageText = vi.fn(async () => undefined);
  openDocument.set({ ensurePageText });
  show();
  near([{ isIntersecting: false }]);
  expect(ensurePageText).not.toHaveBeenCalled();
  near([{ isIntersecting: true }]);
  expect(ensurePageText).toHaveBeenCalledExactlyOnceWith('p1');
  expect(disconnect).toHaveBeenCalled();
});
