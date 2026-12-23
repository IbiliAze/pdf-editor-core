////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IDBObjectStore } from 'fake-indexeddb';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, freshEditor } from '../../../test/editor';
import { installEngine } from '../../../test/engine';
import { installIndexedDb, installTab, libraryKeys } from '../../../test/indexedDb';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type SourceDoc } from '../../document';
import { addElement, beforeReplacing, editor, hasUnsavedWork, installContexts, markSaved } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { inTurn, startKeeping } from './keeping';
import { library } from './library';
import { keepDocuments, removeAllRecent, removeRecent } from './recent';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LARGEST } from '../domain/limits';
import type { KeptRecord } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { listRecords, readDocument, saveDocument } from '../infrastructure/libraryDb';
////////////////////////////////////////////////////////////////////////////////////////??

const { get } = openDocument;

const source = (id: string, over: Partial<SourceDoc> = {}): SourceDoc => ({
  id,
  name: 'lease',
  bytes: new Uint8Array([1, 2, 3]).buffer,
  pdfjs: { getPage: () => Promise.reject(new Error('nothing to draw')), destroy: async () => undefined } as never,
  pageCount: 1,
  encrypted: false,
  ...over,
});
/** A document of two pages of one file, as it is when it has just been opened from that file. */
const open = (id: string, over: Partial<SourceDoc> = {}): void => {
  openDocument.set({
    ...openDocument.get(),
    documentId: id,
    fileName: 'lease',
    sources: { 'src-1': source('src-1', over) },
    pages: blankPages(2).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'src-1', pageIndex } })),
    elements: [],
    past: [],
    future: [],
  });
  markSaved();
};
const box = (id: number, over: object = {}) => element({ id, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9, ...over });
const picture = (id: string, bytes = new ArrayBuffer(4)) => ({ id, bytes, mime: 'image/png' as const, url: '', width: 1, height: 1 });

const settled = async (): Promise<void> => {
  // A save may ask for another one, when the picture of the page is there.
  for (let i = 0; i < 4; i += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await inTurn(async () => undefined);
  }
};
const pass = async (ms: number): Promise<void> => {
  await vi.advanceTimersByTimeAsync(ms);
  await settled();
};
const recordOf = async (id: string) => (await listRecords()).get(id) as KeptRecord | undefined;
const keptElements = async (id: string) => ((await readDocument(id)).snapshot as { elements: { id: number }[] } | undefined)?.elements.map(el => el.id);
const said = () => editor.get().notice?.msg ?? null;

let stop = (): void => undefined;
let tab = installTabLater();
function installTabLater(): ReturnType<typeof installTab> {
  return { hide: () => undefined, show: () => undefined, close: () => undefined };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.UTC(2026, 11, 22, 9) });
  installEngine();
  installIndexedDb();
  tab = installTab();
  freshEditor();
  stop = startKeeping();
});
afterEach(async () => {
  stop();
  await settled();
});

describe('the open document', () => {
  it('is kept soon after it was opened, with what the list says of it', async () => {
    open('d1');
    await pass(299);
    expect(await libraryKeys()).toEqual([]);
    await pass(1);
    expect(await recordOf('d1')).toMatchObject({ name: 'lease', pageCount: 2, bytes: 3, work: 'none', savedAt: Date.now() });
    expect(await libraryKeys()).toEqual(['d1', 'd1/snapshot', 'd1/src-1']);
  });

  it('is written a second and a half after its last change, and its file is not written again', async () => {
    open('d1');
    await pass(300);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    addElement(box(1));
    await pass(1_000);
    addElement(box(2));
    expect(hasUnsavedWork()).toBe(true);
    await pass(1_499);
    expect(put).not.toHaveBeenCalled();
    await pass(1);
    expect(put.mock.calls.map(([, key]) => key)).toEqual([undefined, 'd1/snapshot']);
    expect(await keptElements('d1')).toEqual([1, 2]);
    expect(hasUnsavedWork()).toBe(false);
    expect((await recordOf('d1'))?.work).toBe('here');
    await pass(60_000);
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('does not wait for ever for somebody who never pauses', async () => {
    open('d1');
    await pass(300);
    for (let i = 1; i <= 11; i += 1) {
      addElement(box(i));
      await pass(1_000);
    }
    expect((await keptElements('d1'))?.length).toBe(10);
  });

  it('is written at once when its tab goes out of sight, with what was still being typed', async () => {
    open('d1');
    await pass(300);
    const commit = () => {
      editor.set({ session: null });
      addElement(box(7));
    };
    installContexts([{ name: 'typing', sessions: [{ kind: 'line', commit }] }]);
    editor.set({ session: { kind: 'line' } as never });
    tab.show();
    await settled();
    expect(await keptElements('d1')).toEqual([]);
    tab.hide();
    await settled();
    expect(await keptElements('d1')).toEqual([7]);
    expect(hasUnsavedWork()).toBe(false);
    addElement(box(8));
    tab.close();
    await settled();
    expect(await keptElements('d1')).toEqual([7, 8]);
  });

  it('is written as it was left when another one takes its place before that', async () => {
    open('d1');
    await pass(300);
    addElement(box(1));
    open('d2');
    await settled();
    expect(await keptElements('d1')).toEqual([1]);
    expect((await recordOf('d1'))?.work).toBe('here');
    await pass(300);
    expect(await keptElements('d2')).toEqual([]);
    // Nobody holds it any more, so it can be opened again.
    expect((await navigator.locks.query()).held?.map(({ name }) => name)).toEqual(['em-pdf-document-d2']);
  });

  it('is kept before another one takes its place, so that nobody has to be asked', async () => {
    open('d1');
    await pass(300);
    addElement(box(1));
    const go = vi.fn();
    const asking = beforeReplacing(go);
    await settled();
    await asking;
    expect(go).toHaveBeenCalledOnce();
    expect(await keptElements('d1')).toEqual([1]);
  });

  it('says of its work whether it is in a file', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    expect((await recordOf('d1'))?.work).toBe('here');
    // As after a download of all of it.
    markSaved();
    tab.hide();
    await settled();
    expect((await recordOf('d1'))?.work).toBe('downloaded');
  });

  it('says so in the list soon after it was downloaded, without another change', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    const { changes } = library.get();
    markSaved();
    await settled();
    expect((await recordOf('d1'))?.work).toBe('downloaded');
    expect(library.get().changes).toBeGreaterThan(changes);
  });

  it('is not put back to how it was by a save that began before its tab was left', async () => {
    let answer = (_: { held: []; pending: [] }): void => undefined;
    open('d1');
    await pass(300);
    vi.spyOn(navigator.locks, 'query').mockImplementationOnce(() => new Promise(resolve => (answer = resolve)));
    get().addAsset(picture('img-1'));
    addElement(box(1, { type: 'image', assetId: 'img-1' }));
    await vi.advanceTimersByTimeAsync(1_500);
    addElement(box(2));
    tab.hide();
    await vi.waitFor(async () => expect(await keptElements('d1')).toEqual([1, 2]));
    answer({ held: [], pending: [] });
    await settled();
    expect(await keptElements('d1')).toEqual([1, 2]);
    expect(await libraryKeys()).toEqual(['d1', 'd1/img-1', 'd1/snapshot', 'd1/src-1']);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('keeps no picture that was taken out again', async () => {
    open('d1');
    get().addAsset(picture('img-1'));
    addElement(box(1, { type: 'image', assetId: 'img-1' }));
    await pass(1_500);
    expect(await recordOf('d1')).toMatchObject({ bytes: 7, assets: [{ id: 'img-1' }] });
    get().undo();
    await pass(1_500);
    expect(await recordOf('d1')).toMatchObject({ bytes: 3, assets: [] });
    expect(await libraryKeys()).toEqual(['d1', 'd1/snapshot', 'd1/src-1']);
    get().redo();
    await pass(1_500);
    expect(await libraryKeys()).toEqual(['d1', 'd1/img-1', 'd1/snapshot', 'd1/src-1']);
  });

  it('has a picture of its first page, in which what is marked to be removed is black', async () => {
    const drawn = async () => (await recordOf('d1'))?.picture;
    openDocument.set({ documentId: 'd1', pages: blankPages(1), elements: [] });
    await pass(300);
    const before = await drawn();
    expect(before).toMatch(/^data:image\/jpeg;base64,/);
    addElement(box(1));
    await pass(1_500);
    expect(await drawn()).toBe(before);
    addElement(box(2, { type: 'redact', w: 200, h: 200 }));
    await pass(1_500);
    expect(await drawn()).not.toBe(before);
  });

  it('has none from the moment something is marked to be removed until it is drawn again', async () => {
    openDocument.set({ documentId: 'd1', pages: blankPages(1), elements: [] });
    await pass(300);
    addElement(box(2, { type: 'redact', w: 200, h: 200 }));
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    // The tab may be gone after this, and then nothing draws it again.
    tab.hide();
    await settled();
    expect((put.mock.calls[0][0] as KeptRecord).picture).toBeNull();
    await settled();
    expect((await recordOf('d1'))?.picture).toMatch(/^data:image/);
  });
});

describe('what is being typed beside the pages', () => {
  const commit = vi.fn();
  let words: string | null = null;
  let hear = (): void => undefined;
  const type = (next: string | null): void => {
    words = next;
    hear();
  };
  const typedOf = async (id: string) => (await recordOf(id))?.typed;
  beforeEach(() => {
    stop();
    commit.mockClear();
    words = null;
    const onChange = (listener: () => void) => {
      hear = listener;
      return () => (hear = () => undefined);
    };
    installContexts([{ name: 'beside', typing: { called: 'a reply', now: () => words, onChange, commit, takeBack: async () => undefined } }]);
    stop = startKeeping();
  });

  it('is written like any change, as something that is not finished, and once', async () => {
    open('d1');
    await pass(300);
    expect(await recordOf('d1')).not.toHaveProperty('typed');
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    type('Ha');
    await pass(1_000);
    type('Half');
    expect(hasUnsavedWork()).toBe(true);
    await pass(1_499);
    expect(put).not.toHaveBeenCalled();
    await pass(1);
    // The document itself is as it was opened.
    expect(await recordOf('d1')).toMatchObject({ typed: { beside: 'Half' }, work: 'none' });
    expect(hasUnsavedWork()).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    tab.hide();
    await settled();
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('is written at once when the tab goes out of sight, and gone with the next save when there is none any more', async () => {
    open('d1');
    await pass(300);
    type('Half');
    tab.hide();
    await settled();
    expect(await typedOf('d1')).toEqual({ beside: 'Half' });
    type(null);
    expect(hasUnsavedWork()).toBe(false);
    tab.hide();
    await settled();
    expect(await recordOf('d1')).toMatchObject({ work: 'none' });
    expect(await recordOf('d1')).not.toHaveProperty('typed');
  });

  it('is written of the document that it was typed in when another one takes its place', async () => {
    open('d1');
    await pass(300);
    type('Half');
    // It is forgotten with its document, before that is left.
    words = null;
    open('d2');
    await pass(300);
    expect(await typedOf('d1')).toEqual({ beside: 'Half' });
    expect(await recordOf('d2')).not.toHaveProperty('typed');
  });

  it('is kept nowhere where its document is not', async () => {
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    open('d1', { encrypted: true });
    type('Half');
    await pass(1_500);
    // Somebody has something to lose now.
    expect(said()).toMatch(/was protected, so it is not kept in this browser/);
    keepDocuments(false);
    open('d2');
    type('Half');
    await pass(1_500);
    tab.hide();
    await settled();
    expect(put).not.toHaveBeenCalled();
    expect(hasUnsavedWork()).toBe(true);
  });
});

describe('a document that was protected', () => {
  it('is never written, and that is said when there is something to lose', async () => {
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    open('d1', { encrypted: true });
    await pass(300);
    expect(said()).toBeNull();
    expect(library.get().notKept).toBe('protected');
    addElement(box(1));
    await pass(1_500);
    expect(said()).toMatch(/was protected, so it is not kept in this browser/);
    tab.hide();
    tab.close();
    open('d2');
    await pass(300);
    expect(put.mock.calls.every(([value, key]) => String(key ?? (value as KeptRecord).id).startsWith('d2'))).toBe(true);
    expect(await libraryKeys()).toEqual(['d2', 'd2/snapshot', 'd2/src-1']);
  });

  it('takes away at once what is kept of the one it is added to, says so once, and stays away when it is taken out again', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    openDocument.set(({ sources }) => ({ sources: { ...sources, 'src-2': source('src-2', { encrypted: true }) } }));
    await settled();
    expect(await libraryKeys()).toEqual([]);
    expect(said()).toMatch(/Download it to keep your changes/);
    expect(hasUnsavedWork()).toBe(true);
    editor.set({ notice: null });
    get().undo();
    addElement(box(2));
    await pass(1_500);
    tab.hide();
    await settled();
    expect(await libraryKeys()).toEqual([]);
    expect(said()).toBeNull();
  });
});

describe('a protected file that comes in', () => {
  const bringIn = () => openDocument.set(({ sources }) => ({ sources: { ...sources, 'src-2': source('src-2', { encrypted: true }) } }));

  it('while the document is written for the first time leaves nothing of it', async () => {
    open('d1');
    await vi.advanceTimersByTimeAsync(300);
    bringIn();
    await settled();
    expect(await libraryKeys()).toEqual([]);
  });

  it('is not waited for because the browser had no room a moment ago', async () => {
    open('d1');
    await pass(300);
    const refused = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('Full.', 'QuotaExceededError');
    });
    addElement(box(1));
    await pass(1_500);
    refused.mockRestore();
    expect(await keptElements('d1')).toEqual([]);
    bringIn();
    await settled();
    expect(await libraryKeys()).toEqual([]);
  });
});

describe('a document that has grown too large', () => {
  it('leaves what was kept of it before, says so once, and is kept again when it is smaller', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    get().addAsset(picture('img-1', new ArrayBuffer(LARGEST)));
    addElement(box(2, { type: 'image', assetId: 'img-1' }));
    await pass(1_500);
    expect(await keptElements('d1')).toEqual([1]);
    expect(said()).toMatch(/larger than 100 MB/);
    expect(hasUnsavedWork()).toBe(true);
    get().undo();
    addElement(box(3));
    await pass(1_500);
    expect(await keptElements('d1')).toEqual([1, 3]);
    expect(library.get().notKept).toBeNull();
  });

  it('is said to be kept again as soon as that is undone', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    get().addAsset(picture('img-1', new ArrayBuffer(LARGEST)));
    addElement(box(2, { type: 'image', assetId: 'img-1' }));
    await pass(1_500);
    expect(library.get().notKept).toBe('large');
    get().undo();
    await pass(1_500);
    expect(library.get().notKept).toBeNull();
    expect(hasUnsavedWork()).toBe(false);
  });
});

describe('a browser that has no room', () => {
  const put = IDBObjectStore.prototype.put;
  const refuse = (error: Error = new DOMException('Full.', 'QuotaExceededError')) =>
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw error;
    });

  it('is told of once, is not asked with every change, and stops nobody', async () => {
    const refused = refuse();
    open('d1');
    addElement(box(1));
    await pass(1_500);
    expect(said()).toMatch(/no room to keep your changes/);
    expect(refused).toHaveBeenCalledOnce();
    expect(hasUnsavedWork()).toBe(true);
    editor.set({ notice: null });
    addElement(box(2));
    await pass(5_000);
    expect(refused).toHaveBeenCalledOnce();
    await pass(30_000);
    expect(refused).toHaveBeenCalledTimes(2);
    expect(said()).toBeNull();
    expect(get().elements).toHaveLength(2);
    vi.mocked(IDBObjectStore.prototype.put).mockImplementation(put);
    addElement(box(3));
    await pass(30_000);
    expect(await keptElements('d1')).toEqual([1, 2, 3]);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is asked again as soon as something was removed', async () => {
    open('d1');
    await pass(300);
    open('d2');
    const refused = refuse();
    addElement(box(1));
    await pass(1_500);
    refused.mockRestore();
    void removeRecent('d1');
    await settled();
    addElement(box(2));
    await pass(1_500);
    expect(await keptElements('d2')).toEqual([1, 2]);
  });

  it('is told apart from one that fails in another way', async () => {
    refuse(new Error('Odd.'));
    open('d1');
    addElement(box(1));
    await pass(1_500);
    expect(said()).toMatch(/could not be kept in this browser/);
  });
});

describe('a browser that keeps nothing', () => {
  it('says so in the list, and lets everybody work as before', async () => {
    vi.stubGlobal('indexedDB', undefined);
    open('d1');
    addElement(box(1));
    await pass(60_000);
    tab.hide();
    await settled();
    expect(library.get().isBlocked).toBe(true);
    expect(said()).toBeNull();
    expect(hasUnsavedWork()).toBe(true);
    expect(get().elements).toHaveLength(1);
  });
});

describe('removing the open document', () => {
  it('takes all of it away, and does not put it back with the next change', async () => {
    open('d1');
    addElement(box(1));
    await pass(1_500);
    void removeRecent('d1');
    await settled();
    expect(await libraryKeys()).toEqual([]);
    expect(hasUnsavedWork()).toBe(true);
    addElement(box(2));
    await pass(1_500);
    tab.hide();
    await settled();
    expect(await libraryKeys()).toEqual([]);
    expect(library.get().notKept).toBe('removed');
    expect(said()).toBeNull();
  });

  it('does not put it back when another one takes its place either', async () => {
    open('d1');
    await pass(300);
    void removeRecent('d1');
    await settled();
    addElement(box(1));
    open('d2');
    await pass(300);
    expect(await libraryKeys()).toEqual(['d2', 'd2/snapshot', 'd2/src-1']);
  });

  it('is done with it also while it is being written', async () => {
    open('d1');
    await pass(300);
    addElement(box(1));
    tab.hide();
    void removeAllRecent();
    await settled();
    expect(await libraryKeys()).toEqual([]);
    expect(hasUnsavedWork()).toBe(true);
  });

  it('by another tab is said, once', async () => {
    open('d1');
    await pass(300);
    const other = new BroadcastChannel('em-pdf-library');
    other.postMessage({ removed: ['d1'] });
    await vi.waitFor(() => expect(library.get().notKept).toBe('removed'));
    other.close();
    expect(said()).toMatch(/removed from this browser in another tab/);
  });

  it('by a tab that could not say so is found out with the next save, which does not bring it back', async () => {
    open('d1');
    await pass(300);
    const { removeDocuments } = await import('../infrastructure/libraryDb');
    await removeDocuments(['d1']);
    addElement(box(1));
    await pass(1_500);
    expect(await libraryKeys()).toEqual([]);
    expect(said()).toMatch(/removed from this browser in another tab/);
    expect(hasUnsavedWork()).toBe(true);
  });
});

describe('the switch', () => {
  it('stops at once when it is turned off, and keeps the open document when it is turned on', async () => {
    open('d1');
    await pass(300);
    keepDocuments(false);
    addElement(box(1));
    await pass(1_500);
    tab.hide();
    await settled();
    expect(await keptElements('d1')).toEqual([]);
    expect(hasUnsavedWork()).toBe(true);
    keepDocuments(true);
    await settled();
    expect(await keptElements('d1')).toEqual([1]);
  });

  it('brings back into the browser what was removed from it, because it was asked for', async () => {
    open('d1');
    await pass(300);
    keepDocuments(false);
    void removeAllRecent();
    await settled();
    expect(await libraryKeys()).toEqual([]);
    keepDocuments(true);
    await settled();
    expect(await libraryKeys()).toEqual(['d1', 'd1/snapshot', 'd1/src-1']);
    expect(library.get().notKept).toBeNull();
  });
});

describe('the room for all of them', () => {
  const old = (id: string, savedAt: number, work: KeptRecord['work'] = 'none') =>
    saveDocument({
      record: { id, version: 1, name: id, pageCount: 1, bytes: LARGEST * 1.5, savedAt, work, picture: null, sources: [], assets: [], lastNid: 0 },
      snapshot: {},
      added: new Map(),
      dropped: [],
      isNew: true,
      open: new Set(),
    });

  it('is never made by a document whose changes are nowhere else, and that is said once there is something to lose', async () => {
    await old('older', 1, 'here');
    await old('old', 2, 'here');
    open('d1');
    await pass(300);
    expect(library.get().notKept).toBe('room');
    expect(said()).toBeNull();
    addElement(box(1));
    await pass(40_000);
    expect(said()).toMatch(/no room to keep your changes/);
    expect(hasUnsavedWork()).toBe(true);
    expect([...(await listRecords()).keys()]).toEqual(['old', 'older']);
  });

  it('is not made by a document that is open in another tab', async () => {
    await old('older', 1);
    await old('old', 2);
    let release = (): void => undefined;
    void navigator.locks.request('em-pdf-document-older', () => new Promise<void>(resolve => (release = resolve)));
    open('d1');
    await pass(300);
    release();
    expect([...(await listRecords()).keys()]).toEqual(['d1', 'older']);
  });
});
