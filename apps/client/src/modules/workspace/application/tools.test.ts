////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, blankPages, dragOver, editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, rotatePointForPage } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { beginMove, beginResize, dragTo, endDrag } from './drag';
import { boxGeometry } from './drawTool';
import { editor } from './editorStore';
import { pagePointerDown, pagePointerMove } from './pointer';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (id: number, x: number, pageId = 'p1') => element({ id, type: 'whiteout', pageId, x, y: 10, w: 20, h: 20 });
const move = (clientX: number, clientY: number, shiftKey = false) => dragTo({ clientX, clientY, shiftKey });
const [first, second] = blankPages(2);

beforeEach(() => editorWith([box(1, 10), box(2, 100), box(3, 10, 'p2')], [first, second]));

describe('the page under the pointer', () => {
  it('becomes the one that is worked on, and is measured in its own units', () => {
    editor.set({ zoom: 2, tool: 'whiteout' });
    pagePointerDown(at({ x: 40, y: 60 }) as never, second, null);
    expect(editor.get()).toMatchObject({ activePageId: 'p2', liveDraw: { x: 20, y: 30 } });
  });

  it('ends what is being typed and does no more than that', () => {
    editor.set({ tool: 'whiteout', session: { kind: 'element', id: 99 } as never });
    pagePointerDown(at({ x: 40, y: 60 }) as never, first, null);
    expect(editor.get()).toMatchObject({ session: null, liveDraw: null });
  });

  it('is left alone by a tool that nobody knows', () => {
    editor.set({ tool: 'crayon' });
    expect(() =>
      dragOver(first, [
        { x: 0, y: 0 },
        { x: 9, y: 9 },
      ]),
    ).not.toThrow();
  });
});

describe('selecting', () => {
  beforeEach(() => editor.set({ tool: 'select' }));

  it('takes what the box touches on that page', () => {
    dragOver(first, [
      { x: 0, y: 0 },
      { x: 15, y: 15 },
    ]);
    expect(editor.get()).toMatchObject({ selectedIds: [1], marquee: null });
    dragOver(first, [
      { x: 200, y: 50 },
      { x: 0, y: 0 },
    ]);
    expect(editor.get().selectedIds).toEqual([1, 2]);
  });

  it('shows the box while it is dragged, and not on another page', () => {
    pagePointerDown(at({ x: 50, y: 50 }) as never, first, null);
    pagePointerMove(at({ x: 20, y: 80 }) as never, first, null);
    expect(editor.get().marquee).toEqual({ x: 20, y: 50, w: 30, h: 30 });
    pagePointerMove(at({ x: 0, y: 0 }) as never, second, null);
    expect(editor.get().marquee).toEqual({ x: 20, y: 50, w: 30, h: 30 });
  });

  it('adds to what is selected while Shift is held, and clears it on a click', () => {
    editor.set({ selectedIds: [2] });
    dragOver(
      first,
      [
        { x: 0, y: 0 },
        { x: 15, y: 15 },
      ],
      { shiftKey: true },
    );
    expect(editor.get().selectedIds).toEqual([2, 1]);
    dragOver(first, [{ x: 300, y: 200 }]);
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('leaves out what is tied to the text of the page', () => {
    openDocument.set({
      elements: [element({ id: 5, type: 'edit', pageId: 'p1', lineId: 'l1' })],
      pageText: { p1: { lines: [{ id: 'l1', x: 0, top: 0, width: 50, height: 50 } as never], blocks: [] } },
    });
    dragOver(first, [
      { x: 0, y: 0 },
      { x: 60, y: 60 },
    ]);
    expect(editor.get().selectedIds).toEqual([]);
  });
});

describe('dragging what is selected', () => {
  afterEach(endDrag);

  it('waits until the pointer has clearly moved', () => {
    beginMove({ clientX: 0, clientY: 0 }, [1]);
    move(1, 1);
    expect(openDocument.get().past).toEqual([]);
    move(30, 10);
    move(31, 10);
    expect(elements()[0]).toMatchObject({ x: 41, y: 20 });
    expect(openDocument.get().past).toHaveLength(1);
  });

  it('moves by what the pointer moved on the page, whatever the zoom', () => {
    editor.set({ zoom: 2 });
    beginMove({ clientX: 0, clientY: 0 }, [1, 2]);
    move(20, 40);
    expect(elements()).toMatchObject([{ x: 20, y: 30 }, { x: 110, y: 30 }, { x: 10 }]);
  });

  it('resizes by a handle, in proportion with Shift', () => {
    beginResize({ clientX: 0, clientY: 0 }, elements()[0], 'se');
    move(20, 0);
    expect(elements()[0]).toMatchObject({ w: 40, h: 20 });
    move(20, 0, true);
    expect(elements()[0]).toMatchObject({ w: 40, h: 40 });
  });

  it('leaves alone what cannot be moved or resized, and what has no place', () => {
    const lost = element({ id: 6, type: 'unheard of', pageId: 'p1' });
    openDocument.set({ elements: [lost] });
    beginMove({ clientX: 0, clientY: 0 }, [6]);
    move(20, 20);
    endDrag();
    beginResize({ clientX: 0, clientY: 0 }, lost, 'e');
    move(40, 40);
    const note = element({ id: 7, type: 'note', pageId: 'p1', x: 0, y: 0, text: '', color: '#fde047' });
    openDocument.set({ elements: [note] });
    beginResize({ clientX: 0, clientY: 0 }, note, 'e');
    move(40, 40);
    expect(elements()).toEqual([note]);
  });
});

describe('a box', () => {
  const { rotatePage, resize } = boxGeometry<{ id: number; pageId: string; type: string; x: number; y: number; w: number; h: number } & never>();
  const placed = { id: 1, x: 10, y: 20, w: 100, h: 40 } as never;

  it('turns with its page and stays the right way round', () => {
    expect(rotatePage(placed, p => rotatePointForPage(p, 90, 600, 800))).toMatchObject({ x: 740, y: 10, w: 40, h: 100 });
    expect(rotatePage(placed, p => rotatePointForPage(p, 180, 600, 800))).toMatchObject({ x: 490, y: 740, w: 100, h: 40 });
  });

  it('takes the size it is given', () => {
    expect(resize(placed, { x: 1, y: 2, w: 3, h: 4 })).toEqual({ id: 1, x: 1, y: 2, w: 3, h: 4 });
  });
});
