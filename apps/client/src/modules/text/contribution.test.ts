////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../test/editor';
import { element } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Line, type TextBlock } from '../document';
import { boundsOf, editor, kindOf } from '../workspace';
import { applyStyle, shownStyle } from '../workspace/application/style';
////////////////////////////////////////////////////////////////////////////////////////??

const TINOS = { family: 'Tinos', bold: false, italic: true } as const;
const line = { id: 'l1', x: 10, top: 20, width: 90, height: 14, fontHeight: 11.7, font: TINOS } as Line;
const block = { id: 'b1', x: 5, top: 6, width: 200, height: 80, fontHeight: 9.2, font: TINOS } as TextBlock;
const base = { pageId: 'p1', text: 'new', bg: '#ffffff', color: '#222222' };
const edit = element({ ...base, id: 1, type: 'edit', lineId: 'l1' });
const blockEdit = element({ ...base, id: 2, type: 'blockedit', blockId: 'b1' });
const shown = () => shownStyle(editor.get(), openDocument.get());

beforeEach(() => {
  editorWith([edit, blockEdit]);
  openDocument.set({ pageText: { p1: { lines: [line], blocks: [block] } } });
});

describe('text that was changed', () => {
  it('lies where the line or the paragraph lies', () => {
    expect([boundsOf(edit), boundsOf(blockEdit)]).toEqual([
      { x: 10, y: 20, w: 90, h: 14 },
      { x: 5, y: 6, w: 200, h: 80 },
    ]);
    openDocument.set({ pageText: {} });
    expect([boundsOf(edit), boundsOf(blockEdit)]).toEqual([null, null]);
  });

  it('shows the type the document set it in, until it was given another', () => {
    editor.set({ selectedIds: [1] });
    expect(shown()).toEqual({ ...TINOS, size: 11.7, color: '#222222' });
    editor.set({ selectedIds: [2] });
    expect(shown()).toEqual({ ...TINOS, size: 9.2, color: '#222222' });
    openDocument.set({ elements: [edit, { ...blockEdit, size: 30, font: { family: 'Lato', bold: true, italic: false } } as never] });
    expect(shown()).toMatchObject({ family: 'Lato', size: 30 });
    openDocument.set({ elements: [edit, { ...blockEdit, size: 10.5 } as never] });
    expect(shown().size).toBe(10.5);
    openDocument.set({ elements: [edit, { ...blockEdit, size: 11.9552 } as never] });
    expect(shown().size).toBe(12);
  });

  it('keeps the family it was set in when it is only made bold, whatever the next text is set in', () => {
    editor.set({ selectedIds: [1, 2] });
    applyStyle({ bold: true });
    expect(elements()).toEqual([
      { ...edit, font: { ...TINOS, bold: true } },
      { ...blockEdit, font: { ...TINOS, bold: true } },
    ]);
    applyStyle({ size: 20, color: '#ff0000' });
    expect(elements()).toMatchObject([
      { size: 20, color: '#ff0000' },
      { size: 20, color: '#ff0000' },
    ]);
  });

  it('is part of the page itself, so it cannot be dragged and is in the picture of a redacted page', () => {
    for (const el of [edit, blockEdit]) expect(kindOf(el)).toMatchObject({ pinned: true, pageText: true });
  });
});
