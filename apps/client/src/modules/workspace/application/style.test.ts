////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { applyStyle, shownStyle } from './style';
////////////////////////////////////////////////////////////////////////////////////////??

const ARIMO = { family: 'Arimo', bold: false, italic: false } as const;
const TINOS = { family: 'Tinos', bold: true, italic: false } as const;
const text = (id: number) => element({ id, type: 'text', pageId: 'p1', x: 0, y: 0, w: 100, text: 'hello', size: 20, color: '#ff0000', font: TINOS });
const box = element({ id: 2, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 });
const typing = { kind: 'line', lineId: 'l', pageId: 'p1', text: '', bg: '#ffffff', color: '#00ff00', baseColor: '#000000', font: TINOS, size: 11.6 } as const;
const shown = () => shownStyle(editor.get(), openDocument.get());

beforeEach(() => editorWith([text(1), box, text(3)]));

describe('the style that is shown', () => {
  it('is that of the next text when nothing is selected', () => {
    expect(shown()).toEqual({ ...ARIMO, size: 16, color: '#111827' });
  });

  it('is that of what is selected, as far as it has one', () => {
    editor.set({ selectedIds: [1] });
    expect(shown()).toEqual({ ...TINOS, size: 20, color: '#ff0000' });
    editor.set({ selectedIds: [2] });
    expect(shown()).toEqual({ ...ARIMO, size: 16, color: '#111827' });
  });

  it('is that of what is being typed before anything else', () => {
    editor.set({ selectedIds: [1], session: { ...typing } });
    expect(shown()).toEqual({ ...TINOS, size: 11.6, color: '#00ff00' });
    editor.set({ session: { kind: 'element', id: 1 } });
    expect(shown().color).toBe('#ff0000');
  });
});

describe('changing the style', () => {
  it('changes the next text, and nothing on the page without a selection', () => {
    applyStyle({ bold: true });
    expect(editor.get().textStyle.bold).toBe(true);
    expect(openDocument.get().past).toEqual([]);
  });

  it('changes all that is selected in one step, and passes over what has no type', () => {
    editor.set({ selectedIds: [1, 2, 3] });
    applyStyle({ size: 30, family: 'Lato' });
    expect(elements()).toMatchObject([{ size: 30, font: { family: 'Lato', bold: true }, color: '#ff0000' }, box, { size: 30 }]);
    expect(openDocument.get().past).toHaveLength(1);
  });

  it('gives a drawing another colour, shows the one it has, and leaves its size and its type alone', () => {
    const place = { pageId: 'p1', x: 0, y: 0, w: 9, h: 9, color: '#dc2626' };
    const drawings = ['shape', 'highlight', 'path', 'note'].map((type, i) => element({ ...place, id: i + 1, type, points: [] }));
    editorWith([...drawings, element({ ...place, id: 9, type: 'image' })]);
    editor.set({ selectedIds: [1, 2, 3, 4, 9] });
    expect(shown().color).toBe('#dc2626');
    applyStyle({ color: '#0000ff' });
    expect(elements().map(el => (el as unknown as { color: string }).color)).toEqual(['#0000ff', '#0000ff', '#0000ff', '#0000ff', '#dc2626']);
    const [before] = elements();
    applyStyle({ size: 40 });
    expect(elements()[0]).toBe(before);
    expect(openDocument.get().past).toHaveLength(1);
  });

  it('changes what is being typed and leaves the selection', () => {
    editor.set({ selectedIds: [1], session: { ...typing } });
    applyStyle({ italic: true });
    expect(editor.get().session).toMatchObject({ font: { family: 'Tinos', bold: true, italic: true }, size: 11.6, color: '#00ff00' });
    expect(elements()[0]).toEqual(text(1));
  });
});
