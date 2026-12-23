////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, blankPages, dragOver, editorWith, elements, freshEditor } from '../../../test/editor';
import { installEngine, openWritten } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { boundsOf, editor, kindOf } from '../../workspace';
import { duplicateSelected } from '../../workspace/application/elements';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../../workspace/application/pointer';
import { applyStyle } from '../../workspace/application/style';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useCommenting } from './commenting';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { LineMarkElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

const marks = () => elements() as LineMarkElement[];
const use = (tool: string, page: Page, ...points: { x: number; y: number }[]): LineMarkElement[] => {
  editor.set({ tool });
  dragOver(page, points);
  return marks();
};

describe('a line under words or through them', () => {
  beforeEach(() => {
    freshEditor();
    installEngine();
  });

  it('goes to the words that were dragged over, and offers a comment on them', async () => {
    await openWritten([
      {
        lines: [
          ['Hello there', 50, 200, 20],
          ['Second row', 50, 170, 20],
        ],
      },
    ]);
    const [page] = openDocument.get().pages;
    const [mark] = use('underline', page, { x: 40, y: 92 }, { x: 90, y: 94 });
    expect(mark).toMatchObject({ type: 'linemark', kind: 'underline', pageId: page.id });
    expect(mark.rects).toHaveLength(1);
    expect(mark.rects[0].x).toBeCloseTo(50, 0);
    expect(mark.rects[0].x + mark.rects[0].w).toBeGreaterThan(80);
    expect(mark.rects[0].x + mark.rects[0].w).toBeLessThan(95);
    expect(editor.get().selectedIds).toEqual([]);
    expect(useCommenting.getState().drawn).toEqual({ id: mark.id, tool: 'underline' });
    expect(use('strikeout', page, { x: 40, y: 80 }, { x: 300, y: 135 })[1]).toMatchObject({ kind: 'strikeout', rects: [{}, {}] });
  });
});

describe('a line where no words are', () => {
  const [first, second] = blankPages(2);
  beforeEach(() => editorWith([], [first, second]));

  it('is as long as the drag, and none for a press', () => {
    expect(use('underline', first, { x: 90, y: 60 }, { x: 40, y: 40 })).toMatchObject([{ rects: [{ x: 40, y: 40, w: 50, h: 20 }] }]);
    expect(use('underline', first, { x: 90, y: 60 }, { x: 91, y: 61 })).toHaveLength(1);
    expect(editor.get().liveDraw).toBeNull();
  });

  it('is shown while it is drawn, and stays on the page where it was begun', () => {
    editor.set({ tool: 'strikeout' });
    pagePointerMove(at({ x: 9, y: 9 }) as never, first, null);
    expect(editor.get().liveDraw).toBeNull();
    pagePointerDown(at({ x: 40, y: 40 }) as never, first, null);
    pagePointerMove(at({ x: 90, y: 60 }) as never, first, null);
    pagePointerMove(at({ x: 200, y: 200 }) as never, second, null);
    expect(editor.get().liveDraw).toMatchObject({ type: 'linemark', rects: [{ x: 40, y: 40, w: 50, h: 20 }] });
    pagePointerUp(at({ x: 200, y: 200 }) as never, second, null);
    expect(marks()).toMatchObject([{ pageId: 'p1' }]);
  });

  it('is moved, coloured and turned with its page', () => {
    const [mark] = use('underline', first, { x: 40, y: 40 }, { x: 90, y: 60 });
    const kind = kindOf(mark)!;
    expect(boundsOf(mark)).toEqual({ x: 40, y: 40, w: 50, h: 20 });
    expect(kind.move!(mark, 5, 6)).toMatchObject({ rects: [{ x: 45, y: 46, w: 50, h: 20 }] });
    expect(kind.rotatePage!(mark, ({ x, y }) => ({ x: 300 - y, y: x }), 90)).toMatchObject({ rects: [{ x: 240, y: 40, w: 20, h: 50 }], turn: 90 });
    editor.set({ selectedIds: [mark.id] });
    applyStyle({ color: '#123456' });
    expect(marks()[0].color).toBe('#123456');
  });

  it('is copied with what was said about it, as another comment that nobody has answered', () => {
    const [mark] = use('underline', first, { x: 40, y: 40 }, { x: 90, y: 60 });
    openDocument
      .get()
      .updateElement(mark.id, el => ({ ...el, comment: { text: 'Here', name: 'c1', at: 1, replies: [{ name: 'r', text: 'Yes', at: 2 }] } }) as LineMarkElement);
    editor.set({ selectedIds: [mark.id] });
    duplicateSelected();
    const [, copy] = marks();
    expect(copy.comment).toMatchObject({ text: 'Here', at: 1 });
    expect(copy.comment?.replies).toBeUndefined();
    expect(copy.comment?.name).not.toBe('c1');
  });
});
