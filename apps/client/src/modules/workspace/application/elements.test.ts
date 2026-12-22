////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { addElement, addElements, boundsOf, commitSession, deleteSelected, duplicateSelected, nudgeSelected, redo, removeElements, undo } from './elements';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (id: number, x = 0) => element({ id, type: 'whiteout', pageId: 'p1', x, y: 0, w: 10, h: 10 });
const edit = element({ id: 9, type: 'edit', pageId: 'p1', lineId: 'l1', text: 'new', bg: '#ffffff', color: '#000000' });
const select = (...selectedIds: number[]) => editor.set({ selectedIds });

beforeEach(() => editorWith([box(1), box(2, 50), edit]));

describe('adding', () => {
  it('selects what was added, unless told not to', () => {
    addElement(box(3));
    expect(editor.get().selectedIds).toEqual([3]);
    addElement(box(4), { select: false });
    expect(editor.get().selectedIds).toEqual([3]);
    expect(elements()).toHaveLength(5);
  });

  it('makes one step of several at once, and none of nothing', () => {
    addElements([box(3), box(4)]);
    addElements([]);
    expect(openDocument.get().past).toHaveLength(1);
  });
});

describe('removing', () => {
  it('takes away what is selected, and the selection with it', () => {
    select(1, 9);
    deleteSelected();
    expect(elements()).toEqual([box(2, 50)]);
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('is no step when there was nothing of that name', () => {
    removeElements([77]);
    expect(openDocument.get().past).toEqual([]);
  });
});

describe('duplicating', () => {
  it('puts a copy beside each and selects the copies', () => {
    select(1, 2);
    duplicateSelected();
    const copies = elements().slice(3);
    expect(copies).toMatchObject([
      { x: 12, y: 12 },
      { x: 62, y: 12 },
    ]);
    expect(editor.get().selectedIds).toEqual(copies.map(({ id }) => id));
  });

  it('leaves out what is tied to the text of the page', () => {
    select(9);
    duplicateSelected();
    expect(elements()).toHaveLength(3);
    expect(openDocument.get().past).toEqual([]);
  });
});

describe('nudging', () => {
  it('moves what is selected and can be moved', () => {
    select(1, 9);
    nudgeSelected(3, -1);
    expect(elements()).toEqual([{ ...box(1), x: 3, y: -1 }, box(2, 50), edit]);
  });

  it('does nothing without a selection', () => {
    nudgeSelected(3, 3);
    expect(openDocument.get().past).toEqual([]);
  });
});

describe('undo and redo', () => {
  it('put the pointer to rest, because what was selected may be gone', () => {
    addElement(box(3));
    undo();
    expect(editor.get().selectedIds).toEqual([]);
    select(1);
    redo();
    expect(elements()).toHaveLength(4);
    expect(editor.get().selectedIds).toEqual([]);
    select(1);
    redo();
    expect(editor.get().selectedIds).toEqual([1]);
  });
});

describe('where an element is', () => {
  it('is for its kind to say, by the text of its page when it is tied to that', () => {
    expect(boundsOf(box(2, 50))).toEqual({ x: 50, y: 0, w: 10, h: 10 });
    expect(boundsOf(edit)).toBeNull();
    openDocument.set({ pageText: { p1: { lines: [{ id: 'l1', x: 5, top: 6, width: 70, height: 8 } as never], blocks: [] } } });
    expect(boundsOf(edit)).toEqual({ x: 5, y: 6, w: 70, h: 8 });
    expect(boundsOf(element({ type: 'unheard of', pageId: 'p1' }))).toBeNull();
  });
});

describe('ending what is being typed', () => {
  it('is for its kind to do, and ends in any case', () => {
    commitSession();
    editor.set({ session: { kind: 'unheard of' } as never });
    commitSession();
    expect(editor.get().session).toBeNull();
  });
});
