////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { installIndexedDb, libraryKeys, openLibrary } from '../../../test/indexedDb';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { ROOM } from '../domain/limits';
import type { KeptRecord } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import {
  disconnect,
  listRecords,
  NoRoomError,
  NothingKeptError,
  readDocument,
  removeDocuments,
  removeEverything,
  saveDocument,
  type Saving,
} from './libraryDb';
////////////////////////////////////////////////////////////////////////////////////////??

const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;
const record = (id: string, over: Partial<KeptRecord> = {}): KeptRecord => ({
  id,
  version: 1,
  name: 'lease',
  pageCount: 1,
  bytes: 3,
  savedAt: 1,
  work: 'here',
  picture: null,
  sources: [{ id: 'src-1', name: 'lease', pageCount: 1 }],
  assets: [],
  lastNid: 0,
  ...over,
});
const saving = (id: string, over: Partial<Saving> = {}, about: Partial<KeptRecord> = {}): Saving => ({
  record: record(id, about),
  snapshot: { pages: [id] },
  added: new Map([['src-1', bytes(1, 2, 3)]]),
  dropped: [],
  isNew: true,
  open: new Set(),
  ...over,
});
/** A change to a document that is kept: its files are there already. */
const again = (id: string, over: Partial<Saving> = {}): Saving => saving(id, { isNew: false, added: new Map(), snapshot: { pages: ['changed'] }, ...over });

beforeEach(() => {
  disconnect();
  installIndexedDb();
});

describe('keeping a document', () => {
  it('writes its record, its snapshot and its files, and reads them back', async () => {
    expect(await saveDocument(saving('a'))).toEqual({ isKept: true, gone: [] });
    expect(await libraryKeys()).toEqual(['a', 'a/snapshot', 'a/src-1']);
    const kept = await readDocument('a');
    expect(kept).toMatchObject({ record: record('a'), snapshot: { pages: ['a'] } });
    expect(new Uint8Array(kept.bytesOf('src-1') as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(kept.bytesOf('src-2')).toBeUndefined();
  });

  it('writes the snapshot of a change and no file, and takes away a file that is no longer in it', async () => {
    await saveDocument(saving('a', { added: new Map(['src-1', 'img-2'].map(id => [id, bytes(1)])) }));
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    await saveDocument(again('a', { dropped: ['img-2'] }));
    expect(put.mock.calls.map(([, key]) => key)).toEqual([undefined, 'a/snapshot']);
    expect(await libraryKeys()).toEqual(['a', 'a/snapshot', 'a/src-1']);
    expect((await readDocument('a')).snapshot).toEqual({ pages: ['changed'] });
  });

  it('leaves what was there when it is broken off, whatever had been written by then', async () => {
    await saveDocument(saving('a'));
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (key === 'a/img-2') throw new DOMException('No room.', 'QuotaExceededError');
      return put.call(this, value, key);
    });
    const broken = again('a', { added: new Map([['img-2', bytes(9)]]), record: record('a', { name: 'renamed' }) });
    await expect(saveDocument(broken)).rejects.toMatchObject({ name: 'QuotaExceededError' });
    await expect(saveDocument({ ...broken, isLast: true })).rejects.toMatchObject({ name: 'QuotaExceededError' });
    vi.restoreAllMocks();
    expect(await readDocument('a')).toMatchObject({ record: { name: 'lease' }, snapshot: { pages: ['a'] } });
    expect(await libraryKeys()).toEqual(['a', 'a/snapshot', 'a/src-1']);
  });

  it('does not bring back a document that another tab has removed', async () => {
    await saveDocument(saving('a'));
    await removeDocuments(['a']);
    expect(await saveDocument(again('a'))).toEqual({ isKept: false, gone: [] });
    expect(await libraryKeys()).toEqual([]);
  });

  it('asks nothing first when the page may be gone in a moment, and tells the browser to go ahead', async () => {
    await saveDocument(saving('a'));
    const asked = vi.spyOn(IDBObjectStore.prototype, 'getKey');
    const committed = vi.spyOn(Object.getPrototypeOf((await openLibrary())!.transaction('blobs')) as IDBTransaction, 'commit');
    expect(await saveDocument(again('a', { isLast: true }))).toEqual({ isKept: true, gone: [] });
    expect(asked).not.toHaveBeenCalled();
    expect(committed).toHaveBeenCalledOnce();
    expect((await readDocument('a')).snapshot).toEqual({ pages: ['changed'] });
  });
});

describe('the room there is', () => {
  const half = { bytes: ROOM / 2, work: 'downloaded' as const };

  it('is not made by one whose changes are nowhere else, and then nothing is written', async () => {
    await saveDocument(saving('dear', {}, { ...half, work: 'here' }));
    await expect(saveDocument(saving('new', {}, { bytes: ROOM / 2 + 1 }))).rejects.toThrow(NoRoomError);
    expect(await libraryKeys()).toEqual(['dear', 'dear/snapshot', 'dear/src-1']);
  });

  it('is made by the document that was left alone for longest, and never by one that is open', async () => {
    await saveDocument(saving('oldest', {}, { ...half, savedAt: 1 }));
    await saveDocument(saving('older', {}, { ...half, savedAt: 2 }));
    expect(await saveDocument(saving('new', { open: new Set(['oldest']) }, { ...half, savedAt: 3 }))).toEqual({ isKept: true, gone: ['older'] });
    expect(await libraryKeys()).toEqual(['new', 'oldest', 'new/snapshot', 'new/src-1', 'oldest/snapshot', 'oldest/src-1']);
  });

  it('is looked at again when a file is added to a document, and not for every keystroke', async () => {
    await saveDocument(saving('older', {}, { ...half }));
    await saveDocument(saving('mine', {}, { ...half, savedAt: 2 }));
    const larger = record('mine', { bytes: ROOM / 2 + 1 });
    expect(await saveDocument({ ...again('mine'), record: larger })).toEqual({ isKept: true, gone: [] });
    expect(await saveDocument({ ...again('mine', { added: new Map([['src-2', bytes(1)]]) }), record: larger })).toEqual({ isKept: true, gone: ['older'] });
  });
});

describe('the same file, opened again', () => {
  const untouched = { work: 'none' } as const;

  it('takes the place of the one before, when that was never changed', async () => {
    await saveDocument(saving('first', {}, untouched));
    expect(await saveDocument(saving('second', {}, untouched))).toEqual({ isKept: true, gone: ['first'] });
    expect(await libraryKeys()).toEqual(['second', 'second/snapshot', 'second/src-1']);
  });

  it.each([
    ['somebody worked in the one before', { about: { work: 'downloaded' } as const }],
    ['something is not finished in the one before', { about: { ...untouched, typed: { review: ['Half'] } } }],
    ['it is open in another tab', { open: ['first'] }],
    ['it only has the same name and size', { added: bytes(1, 2, 4) }],
    ['it has another name', { about: { ...untouched, name: 'letter' } }],
  ])('has a place of its own when %s', async (_why, { about, open = [], added }: { about?: Partial<KeptRecord>; open?: string[]; added?: ArrayBuffer }) => {
    await saveDocument(saving('first', added ? { added: new Map([['src-1', added]]) } : {}, about ?? untouched));
    expect(await saveDocument(saving('second', { open: new Set(open) }, untouched))).toEqual({ isKept: true, gone: [] });
  });
});

describe('damaged records beside it', () => {
  it('do not keep a document from being written', async () => {
    await saveDocument(saving('a'));
    const database = (await openLibrary())!;
    const damaged = database.transaction('documents', 'readwrite');
    damaged.objectStore('documents').put({ id: 'b', version: 1, name: 'lease', bytes: 3, work: 'none', sources: 7 });
    damaged.objectStore('documents').put({ id: 'c', version: 1, name: 'lease', bytes: 3, work: 'none', sources: [null] });
    await new Promise(resolve => (damaged.oncomplete = resolve));
    database.close();
    expect(await saveDocument(saving('d', {}, { work: 'none' }))).toEqual({ isKept: true, gone: [] });
    expect(await libraryKeys()).toEqual(['a', 'b', 'c', 'd', 'a/snapshot', 'a/src-1', 'd/snapshot', 'd/src-1']);
  });
});

describe('removing', () => {
  it('leaves nothing of a document behind, and all of the others', async () => {
    for (const id of ['a', 'ab', 'b']) await saveDocument(saving(id));
    await removeDocuments(['a']);
    expect(await libraryKeys()).toEqual(['ab', 'b', 'ab/snapshot', 'ab/src-1', 'b/snapshot', 'b/src-1']);
  });

  it('of everything takes bytes along that no record names', async () => {
    await saveDocument(saving('a', { isNew: true }));
    await saveDocument(again('lost', { isLast: true }));
    await removeEverything();
    expect(await libraryKeys()).toEqual([]);
  });
});

describe('what cannot be read', () => {
  it('is in the list with nothing in it, and does not hide the others', async () => {
    await saveDocument(saving('a'));
    await saveDocument(saving('b'));
    const get = IDBObjectStore.prototype.get;
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, key: IDBValidKey | IDBKeyRange) {
      const request = get.call(this, key);
      if (key !== 'a') return request;
      // As a browser says it of a value whose file is gone from the disk.
      const failing = { transaction: this.transaction, onerror: null as ((event: object) => void) | null };
      request.onsuccess = () => failing.onerror?.({ preventDefault: () => undefined, stopPropagation: () => undefined });
      return failing as never;
    });
    const records = await listRecords();
    expect([...records]).toEqual([
      ['a', undefined],
      ['b', record('b')],
    ]);
  });
});

describe('a browser that keeps nothing', () => {
  it('is said to be one, in each of the ways it refuses, and asked again the next time', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(listRecords()).rejects.toBeInstanceOf(NothingKeptError);
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('Denied.', 'SecurityError');
      },
    });
    await expect(saveDocument(saving('a'))).rejects.toBeInstanceOf(NothingKeptError);
    const refused = { error: null, onerror: null as ((event: object) => void) | null };
    vi.stubGlobal('indexedDB', {
      open: () => {
        setTimeout(() => refused.onerror?.({ preventDefault: () => undefined }));
        return refused;
      },
    });
    await expect(listRecords()).rejects.toBeInstanceOf(NothingKeptError);
    vi.stubGlobal('indexedDB', new IDBFactory());
    expect(await listRecords()).toEqual(new Map());
  });
});

describe('a database of a later release', () => {
  const laterDatabase = (stores: string[]): Promise<void> =>
    new Promise(resolve => {
      const request = indexedDB.open('em-pdf-library', 7);
      request.onupgradeneeded = () => stores.forEach(store => request.result.createObjectStore(store, store === 'documents' ? { keyPath: 'id' } : {}));
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });

  it('is used as it is, when it still has a place for each', async () => {
    await laterDatabase(['documents', 'blobs', 'more']);
    await saveDocument(saving('a'));
    expect([...(await listRecords()).keys()]).toEqual(['a']);
  });

  it('is let alone when it is built in another way', async () => {
    await laterDatabase(['everything']);
    await expect(listRecords()).rejects.toBeInstanceOf(NothingKeptError);
  });

  it('is not held up by a tab that is still open', async () => {
    await saveDocument(saving('a'));
    await laterDatabase([]);
    expect([...(await listRecords()).keys()]).toEqual(['a']);
  });
});
