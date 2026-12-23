////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, blankPages, dragOver, editorWith, freshEditor } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page, type Point, type Rect } from '../../document';
import { editor } from '../../workspace';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../../workspace/application/pointer';
import { undo } from '../../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { clearFrame, cropThese, cropToFrame, frameOn, showWhole, useCropping } from './crop';
import { deletePages, duplicatePages, rotatePages } from './pageActions';
////////////////////////////////////////////////////////////////////////////////////////??

const page = (index = 0): Page => openDocument.get().pages[index];
const crops = (): (Rect | undefined)[] => openDocument.get().pages.map(({ crop }) => crop);
const frame = (index = 0): Rect | null => frameOn(page(index));
const notice = () => editor.get().notice;
const drag = (...points: [number, number][]) =>
  dragOver(
    page(),
    points.map(([x, y]): Point => ({ x, y })),
  );
/** A press on one of the handles of the frame, and a drag from there. */
const pull = (grip: string, from: Point, to: Point) => {
  const target = document.createElement('button');
  target.dataset.grip = grip;
  pagePointerDown({ ...at(from), target } as never, page(), null);
  pagePointerMove(at(to) as never, page(), null);
  pagePointerUp(at(to) as never, page(), null);
};

beforeEach(() => {
  editorWith([], blankPages(3));
  editor.get().setTool('crop');
});

describe('the frame', () => {
  it('is drawn from one corner to the other, whichever way, and not past the edge of the page', () => {
    drag([200, 150], [90, 80], [50, 40]);
    expect(frame()).toEqual({ x: 50, y: 40, w: 150, h: 110 });
    clearFrame();
    drag([300, 200], [900, -50]);
    expect(frame()).toEqual({ x: 300, y: 0, w: 100, h: 200 });
  });

  it('is not begun by a press alone, nor by an unsteady one', () => {
    drag([200, 150], [202, 151]);
    expect(frame()).toBeNull();
  });

  it('is moved from inside, pulled by its handles, and drawn anew from outside', () => {
    drag([50, 40], [200, 150]);
    drag([100, 100], [130, 90]);
    expect(frame()).toEqual({ x: 80, y: 30, w: 150, h: 110 });
    pull('se', { x: 230, y: 140 }, { x: 260, y: 180 });
    expect(frame()).toEqual({ x: 80, y: 30, w: 180, h: 150 });
    pull('w', { x: 80, y: 90 }, { x: 60, y: 10 });
    expect(frame()).toEqual({ x: 60, y: 30, w: 200, h: 150 });
    drag([300, 200], [380, 280]);
    expect(frame()).toEqual({ x: 300, y: 200, w: 80, h: 80 });
  });

  it('stays as it was when it is only pressed', () => {
    drag([50, 40], [200, 150]);
    drag([100, 100], [101, 101]);
    drag([300, 250], [301, 250]);
    expect(frame()).toEqual({ x: 50, y: 40, w: 150, h: 110 });
  });

  it('is as large as something that can be taken hold of', () => {
    drag([50, 40], [70, 44]);
    expect(frame()).toEqual({ x: 50, y: 40, w: 20, h: 10 });
  });

  it('is on one page at a time', () => {
    drag([50, 40], [200, 150]);
    dragOver(page(1), [
      { x: 10, y: 10 },
      { x: 110, y: 60 },
    ]);
    expect([frame(0), frame(1)]).toEqual([null, { x: 10, y: 10, w: 100, h: 50 }]);
  });

  it('begins as the crop that the page has', () => {
    cropThese([page().id], { left: 50, top: 40, right: 150, bottom: 60 });
    editor.get().setTool('crop');
    expect(frame()).toBeNull();
    drag([100, 100], [100, 100]);
    expect(frame()).toEqual({ x: 50, y: 40, w: 200, h: 200 });
    drag([100, 100], [110, 105]);
    expect(frame()).toEqual({ x: 60, y: 45, w: 200, h: 200 });
  });

  it('goes with the page it was drawn on: it is not left over a page that was turned', () => {
    drag([50, 40], [200, 150]);
    rotatePages([page().id], 90);
    expect(frame()).toBeNull();
  });

  it('is held as long as the pointer is, also outside of the page', () => {
    const setPointerCapture = vi.fn();
    const press = { ...at({ x: 50, y: 40 }), pointerId: 7 };
    pagePointerDown({ ...press, currentTarget: { ...press.currentTarget, setPointerCapture } } as never, page(), null);
    expect(setPointerCapture).toHaveBeenCalledWith(7);
  });

  it('is not touched by a pointer that is not pressed', () => {
    pagePointerMove(at({ x: 90, y: 90 }) as never, page(), null);
    pagePointerUp(at({ x: 90, y: 90 }) as never, page(), null);
    expect(useCropping.getState().frame).toBeNull();
  });
});

describe('cropping', () => {
  it('crops the page to the frame, lets go of the tool, and says that nothing was removed', () => {
    drag([50, 40], [200, 150]);
    cropToFrame();
    expect(crops()).toEqual([{ x: 50, y: 40, w: 150, h: 110 }, undefined, undefined]);
    expect(editor.get()).toMatchObject({ tool: 'select', introduced: null });
    expect(notice()?.msg).toMatch(/hidden, not removed.*Redact/);
    expect(useCropping.getState().frame).toBeNull();
  });

  it('does nothing without a frame', () => {
    cropToFrame();
    expect(crops()).toEqual([undefined, undefined, undefined]);
    expect(notice()).toBeNull();
  });

  it('cuts the same off several pages in one step, which is undone in one', () => {
    cropThese(['p1', 'p3'], { left: 10, top: 20, right: 30, bottom: 40 });
    const crop = { x: 10, y: 20, w: 360, h: 240 };
    expect(crops()).toEqual([crop, undefined, crop]);
    undo();
    expect(crops()).toEqual([undefined, undefined, undefined]);
  });

  it('says which pages are too small for it, and leaves them as they are', () => {
    editorWith([], [...blankPages(2), { ...blankPages(1, { width: 60, height: 60 })[0], id: 'small' }]);
    cropThese(['p1', 'p2', 'small'], { left: 30, top: 30, right: 30, bottom: 30 });
    expect(crops()[2]).toBeUndefined();
    expect(notice()).toMatchObject({ type: 'error', msg: expect.stringMatching(/^Page 3 is too small .* stays as it was/) });
    cropThese(['p1', 'p2', 'small'], { left: 300, top: 0, right: 95, bottom: 0 });
    expect(notice()?.msg).toMatch(/^Nothing would be left of these pages/);
    expect(openDocument.get().past).toHaveLength(1);
  });

  it('shows whole pages again, and says nothing of a crop then', () => {
    cropThese(['p1', 'p2'], { left: 10, top: 20, right: 30, bottom: 40 });
    editor.set({ notice: null });
    showWhole(['p1', 'p2', 'p3']);
    expect(crops()).toEqual([undefined, undefined, undefined]);
    expect(notice()).toBeNull();
  });

  it('is nothing to undo when nothing was cut off', () => {
    cropThese(['p1'], { left: 0, top: 0, right: 0, bottom: 0 });
    showWhole(['p1']);
    expect(openDocument.get().past).toHaveLength(0);
  });
});

describe('a cropped page', () => {
  const crop = { x: 50, y: 40, w: 150, h: 110 };
  beforeEach(() => {
    freshEditor();
    openDocument.set({ pages: blankPages(3), elements: [element({ id: 1, type: 'whiteout', pageId: 'p1', x: 60, y: 50, w: 20, h: 10 })] });
    cropThese(['p1'], { left: 50, top: 40, right: 200, bottom: 150 });
  });

  it('keeps what is on it where it is', () => {
    expect(page().crop).toEqual(crop);
    expect(openDocument.get().elements).toMatchObject([{ x: 60, y: 50 }]);
  });

  it('is copied with its crop, and the copy is cropped on its own from then on', () => {
    duplicatePages(['p1']);
    expect(crops()).toEqual([crop, crop, undefined, undefined]);
    showWhole([page(1).id]);
    expect(crops()).toEqual([crop, undefined, undefined, undefined]);
  });

  it('comes back cropped when it was deleted by mistake', () => {
    deletePages(['p1']);
    expect(crops()).toEqual([undefined, undefined]);
    undo();
    expect(crops()).toEqual([crop, undefined, undefined]);
  });

  it('is turned with its crop and what is on it, and back', () => {
    rotatePages(['p1'], 90);
    expect(page().crop).toEqual({ x: 300 - 40 - 110, y: 50, w: 110, h: 150 });
    expect(openDocument.get().elements).toMatchObject([{ x: 300 - 50 - 10, y: 60, w: 10, h: 20 }]);
    rotatePages(['p1'], -90);
    expect(page().crop).toEqual(crop);
  });
});
