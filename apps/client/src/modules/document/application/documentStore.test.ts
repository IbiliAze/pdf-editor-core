////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { fileOf, installEngine, openWritten, written } from '../../../test/engine';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { openDocument } from './documentStore';
import { extendDocument } from './extensions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { addRotation, nid, totalRotation, type Page, type Snapshot, type StoredDocument } from '../domain';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (id: number, pageId = 'p1') => element({ id, type: 'whiteout', pageId, x: 0, y: 0, w: 10, h: 10 });
const get = openDocument.get;
const turn = (s: Snapshot): Snapshot => ({ ...s, pages: s.pages.map(page => ({ ...page, rotation: addRotation(page.rotation, 90) })) });
/** Puts a file behind the page `p1`, of which nothing is known but that it can be read. */
const withPdf = () =>
  openDocument.set(s => ({
    pages: s.pages.map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex } })),
    sources: { d: { pdfjs: { getPage: async () => ({ getViewport: () => ({}) }), destroy: async () => undefined } } as never },
  }));

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('opening a document', () => {
  it('takes the place of what was open, history and all', async () => {
    await openWritten([{ lines: [['First', 40, 200]] }], 'first.pdf');
    get().setFormValue('name', 'Ada');
    const { documentId: first, sources } = get();
    const [before] = Object.values(sources);
    const destroyed = vi.spyOn(before.pdfjs, 'destroy');
    await openWritten([{ lines: [['Second', 40, 200]] }], 'second.pdf');
    expect(get()).toMatchObject({ fileName: 'second', formValues: {}, past: [], loading: false });
    expect(get().documentId).toMatch(/^[0-9a-f]{32}$/);
    expect(get().documentId).not.toBe(first);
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

  it('leaves another document alone that was opened while the file was still being read', async () => {
    const other = fileOf(await (await written([{ lines: [] }])).save(), 'other.pdf');
    let goOn = () => {};
    extendDocument({ readers: [], forget: [], makeWay: [() => new Promise(resolve => (goOn = () => resolve(s => ({ ...s, formValues: { a: 'b' } }))))] });
    await openWritten([{ lines: [] }]);
    const adding = get().addSource(await second());
    await vi.waitFor(() => expect(goOn.toString()).toContain('resolve('));
    await get().openFile(other);
    const { pages, sources } = get();
    goOn();
    expect(await adding).toBe(0);
    expect(get()).toMatchObject({ fileName: 'other', pages, sources, formValues: {}, past: [] });
    expect(Object.keys(get().sources)).toHaveLength(1);
  });
});

describe('opening what was kept', () => {
  /** A document as it lies in the browser: the bytes of its files and pictures, and what was made of them. */
  const stored = async (over: Partial<StoredDocument> = {}): Promise<StoredDocument & { snapshot: Snapshot }> => {
    await openWritten([{ lines: [['Kept', 40, 200]] }, { lines: [] }], 'kept.pdf');
    const { sources, pages } = get();
    const [{ pdfjs: _pdfjs, ...source }] = Object.values(sources);
    const picture = { id: 'img-1', bytes: new Uint8Array([1, 2, 3]).buffer, mime: 'image/png' as const, width: 3, height: 2 };
    const kept: Snapshot = { pages: pages.toReversed(), elements: [box(70, pages[0].id)], formValues: { name: 'Ada' }, decorations: {}, parts: {} };
    get().closeDocument();
    return { documentId: 'd1', fileName: 'kept', sources: [source], assets: [picture], lastNid: 80, ...over, snapshot: { ...kept, ...over.snapshot } };
  };

  it('brings back its pages, what was added, and its pictures, with nothing to undo', async () => {
    const kept = await stored();
    await get().openStored(kept);
    expect(get().snapshot()).toEqual(kept.snapshot);
    expect(get()).toMatchObject({ documentId: 'd1', fileName: 'kept', past: [], future: [], loading: false });
    expect(get().assets['img-1']).toMatchObject({ width: 3, height: 2, url: expect.stringMatching(/^blob:/) });
    await get().ensureAllPageText();
    expect(get().pageText[kept.snapshot.pages[1].id].lines).toMatchObject([{ text: 'Kept' }]);
  });

  it('gives a new element no number that the document has, in use or taken away since', async () => {
    await get().openStored(await stored());
    expect(nid()).toBe(81);
    await get().openStored(await stored({ lastNid: undefined, snapshot: { elements: [box(200)] } }));
    expect(nid()).toBe(201);
  });

  it('bears that an older release kept less', async () => {
    const { snapshot, ...rest } = await stored();
    await get().openStored({ ...rest, snapshot: { pages: snapshot.pages } });
    expect(get().snapshot()).toEqual({ pages: snapshot.pages, elements: [], formValues: {}, decorations: {}, parts: {} });
  });

  it('leaves what was open when it cannot be read, and holds on to nothing', async () => {
    const kept = await stored();
    await openWritten([{ lines: [] }], 'first.pdf');
    const damaged = { ...kept.sources[0], id: 'src-2', bytes: new Uint8Array([1, 2, 3]).buffer };
    await expect(get().openStored({ ...kept, sources: [...kept.sources, damaged] })).rejects.toThrow();
    expect(get()).toMatchObject({ fileName: 'first', loading: false });
  });

  it('takes no reading of a page from before for one of its own', async () => {
    const kept = await stored();
    await get().openStored(kept);
    const [{ id }] = kept.snapshot.pages;
    const releases: ((words: string) => void)[] = [];
    const read = () => new Promise<object>(resolve => releases.push(words => resolve({ text: { lines: [words], blocks: [] } })));
    extendDocument({ readers: [{ name: 'slow', read }], forget: [] });
    const before = get().ensurePageText(id);
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    await get().openStored(kept);
    const after = get().ensurePageText(id);
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[0]('before');
    await before;
    expect(get().pageText).toEqual({});
    releases[1]('after');
    await after;
    expect(get().pageText[id]).toEqual({ lines: ['after'], blocks: [] });
  });
});

describe('adding another file', () => {
  it('asks each context to make room for it, and is one step with what they change', async () => {
    await openWritten([{ lines: [] }]);
    const seen: string[] = [];
    const makeWay = (id: number) => async (source: { name: string }) => {
      seen.push(source.name);
      return (s: Snapshot) => ({ ...s, elements: [...s.elements, box(id)] });
    };
    extendDocument({ readers: [], forget: [], makeWay: [makeWay(1), makeWay(2)] });
    const before = get().snapshot();
    await get().addSource(fileOf(await (await written([{ lines: [] }])).save(), 'more.pdf'));
    expect(seen).toEqual(['more', 'more']);
    expect(get()).toMatchObject({ pages: [{}, {}], elements: [{ id: 1 }, { id: 2 }], past: [before] });
    get().undo();
    expect(get().snapshot()).toEqual(before);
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
    expect(get()).toMatchObject({ pages: [], sources: {}, fileName: '', documentId: '' });
    expect(forget).toHaveBeenCalledOnce();
  });

  it('lets the pictures go as well', async () => {
    editorWith();
    get().addAsset({ id: 'img-1', bytes: new ArrayBuffer(1), mime: 'image/png', url: 'blob:picture', width: 1, height: 1 });
    const revoked = vi.spyOn(URL, 'revokeObjectURL');
    get().closeDocument();
    expect(get().assets).toEqual({});
    expect(revoked).toHaveBeenCalledExactlyOnceWith('blob:picture');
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
  });

  it('is done again at the new angle when it was turned, and when that is undone', async () => {
    editorWith();
    const angles: number[] = [];
    extendDocument({
      readers: [
        {
          name: 'spy',
          read: async (_pdfPage, _viewport, page) => {
            angles.push(totalRotation(page));
            return {};
          },
        },
      ],
      forget: [],
    });
    withPdf();
    await get().ensurePageText('p1');
    get().commit(turn);
    expect(get().pageText).toEqual({});
    await get().ensurePageText('p1');
    get().undo();
    expect(get().pageText).toEqual({});
    await get().ensurePageText('p1');
    get().redo();
    await get().ensurePageText('p1');
    expect(angles).toEqual([0, 90, 0, 90]);
    get().commit(s => ({ ...s, elements: [box(1)] }));
    expect(Object.keys(get().pageText)).toEqual(['p1']);
  });

  it('is waited for by whoever asks while it goes on, and starts again when the page is turned under it', async () => {
    editorWith();
    const angles: number[] = [];
    let release = (): void => undefined;
    const read = (_pdfPage: unknown, _viewport: unknown, page: Page) => {
      angles.push(totalRotation(page));
      return new Promise<object>(resolve => {
        release = () => resolve({});
      });
    };
    extendDocument({ readers: [{ name: 'slow', read }], forget: [] });
    withPdf();
    void get().ensurePageText('p1');
    let isDone = false;
    const all = get()
      .ensureAllPageText()
      .then(() => {
        isDone = true;
      });
    await vi.waitFor(() => expect(angles).toEqual([0]));
    expect(isDone).toBe(false);
    get().commit(turn);
    release();
    await vi.waitFor(() => expect(angles).toEqual([0, 90]));
    expect(get().pageText).toEqual({});
    release();
    await all;
    expect(Object.keys(get().pageText)).toEqual(['p1']);
  });

  it('comes to nothing when the page is gone by then', async () => {
    editorWith();
    withPdf();
    const reading = get().ensurePageText('p1');
    get().closeDocument();
    await reading;
    expect(get().pageText).toEqual({});
  });

  it('finds nothing on a blank page, on one that cannot be read, and where there is none', async () => {
    editorWith([], [...blankPages(1), { ...blankPages(1)[0], id: 'lost', source: { kind: 'pdf', docId: 'gone', pageIndex: 0 } }]);
    openDocument.set({ sources: { gone: { pdfjs: { getPage: () => Promise.reject(new Error('damaged')) } } as never } });
    await get().ensurePageText('p1');
    await get().ensurePageText('lost');
    await get().ensurePageText('no such page');
    expect(get().pageText).toEqual({ p1: { lines: [], blocks: [] }, lost: { lines: [], blocks: [] } });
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

  it('take back what a context keeps with the document', () => {
    get().setParts({ outline: ['Contents'] } as never);
    expect(get().snapshot().parts).toEqual({ outline: ['Contents'] });
    get().undo();
    expect(get().parts).toEqual({});
    get().redo();
    get().closeDocument();
    expect(get().parts).toEqual({});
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

describe('text that is kept with the document and is in no file', () => {
  const kept = {
    name: 'kept',
    addTo: (text: { lines: unknown[] }, page: Page, parts: object) =>
      words(parts) ? { ...text, lines: [`${page.id}: ${words(parts)}`] } : { ...text, lines: [] },
  };
  const words = (parts: object): string => (parts as { spec?: string }).spec ?? '';
  const say = (spec?: string): void => get().setParts({ spec } as never);
  beforeEach(() => {
    editorWith([], blankPages(2));
    extendDocument({ readers: [kept as never], forget: [] });
  });

  it('is there as soon as its page is read', async () => {
    say('heron');
    await get().ensurePageText('p1');
    expect(get().pageText).toEqual({ p1: { lines: ['p1: heron'], blocks: [] } });
  });

  it('comes and goes with the step that kept it, on the pages that were read', async () => {
    await get().ensurePageText('p1');
    say('heron');
    expect(get().pageText).toEqual({ p1: { lines: ['p1: heron'], blocks: [] } });
    say('grebe');
    get().undo();
    expect(get().pageText.p1.lines).toEqual(['p1: heron']);
    get().undo();
    expect(get().pageText.p1.lines).toEqual([]);
    get().redo();
    expect(get().pageText.p1.lines).toEqual(['p1: heron']);
  });

  it('is not asked for again by a change to something else', async () => {
    await get().ensurePageText('p1');
    say('heron');
    const before = get().pageText;
    get().commit(s => ({ ...s, elements: [box(1)] }));
    expect(get().pageText).toBe(before);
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
