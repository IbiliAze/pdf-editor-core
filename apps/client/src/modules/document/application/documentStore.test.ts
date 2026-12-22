////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { fileOf, installEngine, openWritten, written } from '../../../test/engine';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { openDocument } from './documentStore';
import { extendDocument } from './extensions';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (id: number, pageId = 'p1') => element({ id, type: 'whiteout', pageId, x: 0, y: 0, w: 10, h: 10 });
const get = openDocument.get;

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('opening a document', () => {
  it('takes the place of what was open, history and all', async () => {
    await openWritten([{ lines: [['First', 40, 200]] }], 'first.pdf');
    get().setFormValue('name', 'Ada');
    const [before] = Object.values(get().sources);
    const destroyed = vi.spyOn(before.pdfjs, 'destroy');
    await openWritten([{ lines: [['Second', 40, 200]] }], 'second.pdf');
    expect(get()).toMatchObject({ fileName: 'second', formValues: {}, past: [], loading: false });
    expect(Object.keys(get().sources)).not.toContain(before.id);
    expect(destroyed).toHaveBeenCalledOnce();
  });

  it('leaves what was open when the file cannot be read', async () => {
    await openWritten([{ lines: [] }], 'first.pdf');
    await expect(get().openFile(fileOf(new Uint8Array([1, 2, 3])))).rejects.toThrow();
    expect(get()).toMatchObject({ fileName: 'first', loading: false });
    expect(get().pages).toHaveLength(1);
  });

  it('is loading until it is there', async () => {
    const opening = get().openFile(fileOf(await (await written([{ lines: [] }])).save()));
    expect(get().loading).toBe(true);
    await opening;
    expect(get().loading).toBe(false);
  });
});

describe('adding another file', () => {
  const second = async () => fileOf(await (await written([{ lines: [] }, { lines: [] }])).save(), 'more.pdf');

  it('puts its pages after the one that is named, as one step', async () => {
    await openWritten([{ lines: [] }, { lines: [] }]);
    const [first, last] = get().pages;
    expect(await get().addSource(await second(), first.id)).toBe(2);
    expect(get().pages.map(page => page.id)).toEqual([first.id, expect.any(String), expect.any(String), last.id]);
    get().undo();
    expect(get().pages).toEqual([first, last]);
  });

  it('puts them at the end when no page is named', async () => {
    await openWritten([{ lines: [] }]);
    const [first] = get().pages;
    await get().addSource(await second());
    expect(get().pages).toHaveLength(3);
    expect(get().pages[0]).toBe(first);
  });
});

describe('closing', () => {
  it('forgets the document, and what the contexts kept of it', async () => {
    await openWritten([{ lines: [] }]);
    const forget = vi.fn();
    extendDocument({ readers: [], forget: [forget] });
    const [{ pdfjs }] = Object.values(get().sources);
    vi.spyOn(pdfjs, 'destroy').mockRejectedValue(new Error('gone already'));
    get().closeDocument();
    expect(get()).toMatchObject({ pages: [], sources: {}, fileName: '' });
    expect(forget).toHaveBeenCalledOnce();
  });
});

describe('reading a page', () => {
  it('is done once, however often it is asked for', async () => {
    await get().openFile(fileOf(await (await written([{ lines: [['Once', 40, 200]] }])).save()));
    const read = vi.fn(async () => ({}));
    extendDocument({ readers: [{ name: 'spy', read }], forget: [] });
    const [{ id }] = get().pages;
    await Promise.all([get().ensurePageText(id), get().ensurePageText(id)]);
    await get().ensurePageText(id);
    expect(read).toHaveBeenCalledOnce();
    get().invalidatePageText([id]);
    await get().ensurePageText(id);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('finds nothing on a blank page, on one that cannot be read, and where there is none', async () => {
    editorWith([], [...blankPages(1), { ...blankPages(1)[0], id: 'lost', source: { kind: 'pdf', docId: 'gone', pageIndex: 0 } }]);
    openDocument.set({ sources: { gone: { pdfjs: { getPage: () => Promise.reject(new Error('damaged')) } } as never } });
    await get().ensurePageText('p1');
    await get().ensurePageText('lost');
    await get().ensurePageText('no such page');
    expect(get().pageText).toEqual({ p1: { lines: [], blocks: [] }, lost: { lines: [], blocks: [] } });
    expect(get().pendingText).toEqual({});
  });

  it('says how far it is when all of them are read', async () => {
    editorWith([], blankPages(2));
    const progress = vi.fn();
    await get().ensureAllPageText(progress);
    expect(progress.mock.calls).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });
});

describe('undo and redo', () => {
  beforeEach(() => editorWith());

  it('go one step back and forth', () => {
    get().commit(s => ({ ...s, elements: [box(1)] }));
    get().setDecorations({ watermark: undefined });
    expect(get().undo()).toBe(true);
    expect(get().undo()).toBe(true);
    expect(get().elements).toEqual([]);
    expect(get().undo()).toBe(false);
    expect(get().redo()).toBe(true);
    expect(get().elements).toEqual([box(1)]);
    expect(get().redo()).toBe(true);
    expect(get().redo()).toBe(false);
  });

  it('make no step of a change that changes nothing', () => {
    get().commit(s => s);
    expect(get().past).toEqual([]);
  });

  it('take a drag back in one step', () => {
    get().commit(s => ({ ...s, elements: [box(1)] }));
    get().pushHistory();
    for (const x of [1, 2, 3]) get().updateElement(1, el => ({ ...el, x }) as never, true);
    expect(get().elements[0]).toMatchObject({ x: 3 });
    get().undo();
    expect(get().elements[0]).toMatchObject({ x: 0 });
  });

  it('take a change to one element back on its own', () => {
    get().commit(s => ({ ...s, elements: [box(1), box(2)] }));
    get().updateElement(2, el => ({ ...el, x: 7 }) as never);
    expect(get().elements).toMatchObject([{ x: 0 }, { x: 7 }]);
    get().undo();
    expect(get().elements).toMatchObject([{ x: 0 }, { x: 0 }]);
  });
});

describe('pictures', () => {
  it('stay when a step is taken back, so that it can be taken again', () => {
    editorWith();
    const asset = { id: 'img-1', bytes: new ArrayBuffer(1), mime: 'image/png' as const, url: '', width: 1, height: 1 };
    get().addAsset(asset);
    get().undo();
    expect(get().assets).toEqual({ 'img-1': asset });
  });
});
