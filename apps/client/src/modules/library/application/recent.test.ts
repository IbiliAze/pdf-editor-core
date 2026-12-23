////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { installEngine, openWritten } from '../../../test/engine';
import { installIndexedDb, installTab, libraryKeys, openLibrary } from '../../../test/indexedDb';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument } from '../../document';
import { addElement, editor, hasUnsavedWork, markSaved } from '../../workspace';
import { useReplacing } from '../../workspace/application/replacing';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { inTurn, startKeeping } from './keeping';
import { library } from './library';
import { openRecent, refreshRecent, removeAllRecent, removeRecent } from './recent';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { disconnect, listRecords } from '../infrastructure/libraryDb';
////////////////////////////////////////////////////////////////////////////////////////??

const { get } = openDocument;
const said = () => editor.get().notice?.msg ?? null;
const box = () => element({ id: nid(), type: 'whiteout', pageId: get().pages[0].id, x: 0, y: 0, w: 9, h: 9 });

let tab: ReturnType<typeof installTab>;
let stop = (): void => undefined;
const newTab = (): void => {
  stop();
  freshEditor();
  stop = startKeeping();
};
/** What waits is written at once, as when the tab is left. */
const kept = async (): Promise<void> => {
  tab.hide();
  for (let i = 0; i < 4; i += 1) await inTurn(async () => undefined);
  await vi.waitFor(async () => expect((await listRecords()).has(get().documentId)).toBe(true));
};
/** A document of one page that was opened and is in the browser. Answers with its id. */
const keep = async (name: string): Promise<string> => {
  await openWritten([{ lines: [[name, 40, 200]] }], `${name}.pdf`);
  await kept();
  return get().documentId;
};
const listed = async (id: string) => {
  await refreshRecent();
  return library.get().recent!.find(recent => recent.id === id)!;
};
const reopened = async (id: string): Promise<void> => {
  const before = get().documentId;
  await openRecent(await listed(id));
  await vi.waitFor(() => expect(get().documentId !== before || editor.get().notice).toBeTruthy(), { timeout: 5_000 });
};
/** Another tab has it open. Answers with what closes it there. */
const openElsewhere = async (id: string): Promise<() => void> => {
  let close = (): void => undefined;
  await new Promise<void>(open => {
    void navigator.locks.request(`em-pdf-document-${id}`, () => {
      open();
      return new Promise<void>(resolve => (close = resolve));
    });
  });
  return close;
};
/** Changes what lies in the browser without the editor's knowledge. */
const tamper = async (change: (documents: IDBObjectStore, blobs: IDBObjectStore) => void): Promise<void> => {
  const database = (await openLibrary())!;
  const work = database.transaction(['documents', 'blobs'], 'readwrite');
  change(work.objectStore('documents') as never, work.objectStore('blobs') as never);
  await new Promise(resolve => (work.oncomplete = resolve));
  database.close();
};

beforeEach(() => {
  installEngine();
  installIndexedDb();
  tab = installTab();
  newTab();
});
afterEach(() => stop());

describe('the list of recent documents', () => {
  it('has the one that was used last at the top', async () => {
    const letter = await keep('letter');
    const lease = await keep('lease');
    await refreshRecent();
    expect(library.get().recent?.map(({ id }) => id)).toEqual([lease, letter]);
    await reopened(letter);
    await kept();
    await vi.waitFor(async () => {
      await refreshRecent();
      expect(library.get().recent?.map(({ name }) => name)).toEqual(['letter', 'lease']);
    });
  });

  it('is empty where the browser keeps nothing, and says why', async () => {
    vi.stubGlobal('indexedDB', undefined);
    stop();
    await refreshRecent();
    expect(library.get()).toMatchObject({ recent: [], isBlocked: true });
    vi.stubGlobal('indexedDB', new IDBFactory());
    await refreshRecent();
    expect(library.get()).toMatchObject({ recent: [], isBlocked: false });
  });

  it('is what was asked for last, though an older answer comes later', async () => {
    stop();
    await refreshRecent();
    const older = refreshRecent();
    // Before that is answered, the browser stops keeping anything for the page.
    disconnect();
    vi.stubGlobal('indexedDB', undefined);
    await refreshRecent();
    await older;
    expect(library.get()).toMatchObject({ recent: [], isBlocked: true });
  });
});

describe('opening one again', () => {
  it('goes on in the same record, and does not write its file again', async () => {
    const id = await keep('letter');
    newTab();
    library.set({ dialogOpen: true });
    await reopened(id);
    expect(get()).toMatchObject({ documentId: id, fileName: 'letter' });
    expect(library.get().dialogOpen).toBe(false);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    addElement(box());
    await kept();
    expect(put.mock.calls.map(([, key]) => key).filter(key => String(key).includes('src-'))).toEqual([]);
    expect((await listRecords()).size).toBe(1);
    expect(said()).toBeNull();
  });

  it('knows whether its work is in a file already', async () => {
    const id = await keep('letter');
    addElement(box());
    await kept();
    newTab();
    await reopened(id);
    expect((await listed(id)).work).toBe('here');
    markSaved();
    await kept();
    await vi.waitFor(async () => expect((await listed(id)).work).toBe('downloaded'));
    newTab();
    await reopened(id);
    // Nothing is kept from now on, and still there is nothing to lose.
    void removeRecent(id);
    await inTurn(async () => undefined);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is one thing at a time, so a second click does not open a copy of what the first one opens', async () => {
    const id = await keep('letter');
    newTab();
    const recent = await listed(id);
    void openRecent(recent);
    void openRecent(recent);
    await vi.waitFor(() => expect(get().documentId).not.toBe(''), { timeout: 5_000 });
    for (let i = 0; i < 20; i += 1) await inTurn(async () => undefined);
    await new Promise(resolve => void setTimeout(resolve, 100));
    expect(get()).toMatchObject({ documentId: id, fileName: 'letter' });
    expect(said()).toBeNull();
  });

  it('opens a copy, and says so, while another tab has it', async () => {
    const id = await keep('letter');
    newTab();
    const close = await openElsewhere(id);
    await reopened(id);
    expect(get().documentId).not.toBe(id);
    expect(get().fileName).toBe('letter (copy)');
    expect(said()).toMatch(/“letter” is open in another tab, so this is a copy/);
    addElement(box());
    await kept();
    const copy = get().documentId;
    expect((await libraryKeys()).filter(key => key.startsWith(copy)).length).toBe(3);
    const elementsOf = async (which: string) => {
      const { readDocument } = await import('../infrastructure/libraryDb');
      return ((await readDocument(which)).snapshot as { elements: unknown[] }).elements.length;
    };
    expect([await elementsOf(id), await elementsOf(copy)]).toEqual([0, 1]);
    // A copy of a copy does not grow a longer name.
    newTab();
    const closeCopy = await openElsewhere(copy);
    await reopened(copy);
    expect(get().fileName).toBe('letter (copy)');
    close();
    closeCopy();
  });

  it.each([
    ['has no locks', undefined],
    ['refuses them', { request: () => Promise.reject(new Error('No.')), query: () => Promise.reject(new Error('No.')) }],
  ])('just opens it where the browser %s', async (_how, locks) => {
    vi.stubGlobal('navigator', { locks });
    const id = await keep('letter');
    newTab();
    await reopened(id);
    expect(get()).toMatchObject({ documentId: id, fileName: 'letter' });
  });

  it('asks first when the open document would be lost by it', async () => {
    const id = await keep('letter');
    await openWritten([{ lines: [['Secret', 40, 200]] }], 'secret.pdf');
    openDocument.set(({ sources }) => ({ sources: Object.fromEntries(Object.entries(sources).map(([key, source]) => [key, { ...source, encrypted: true }])) }));
    addElement(box());
    await openRecent(await listed(id));
    expect(get().fileName).toBe('secret');
    useReplacing.getState().go?.();
    await vi.waitFor(() => expect(get().documentId).toBe(id), { timeout: 5_000 });
  });
});

describe('one that cannot be opened', () => {
  const broken: [string, (id: string) => Promise<void>][] = [
    ['whose file is missing', id => tamper((_documents, blobs) => blobs.delete(IDBKeyRange.bound(`${id}/src`, `${id}/srd`)))],
    [
      'whose file is damaged',
      id =>
        tamper(
          (_documents, blobs) =>
            void (blobs.getAllKeys().onsuccess = ({ target }) =>
              (target as IDBRequest<string[]>).result.filter(key => key.startsWith(`${id}/src`)).forEach(key => blobs.put(new ArrayBuffer(9), key))),
        ),
    ],
    ['without a snapshot', id => tamper((_documents, blobs) => blobs.delete(`${id}/snapshot`))],
  ];
  it.each(broken)('%s says so, leaves the open one alone, and can be removed', async (_which, damage) => {
    const id = await keep('letter');
    const open = await keep('lease');
    await damage(id);
    await openRecent(await listed(id));
    await vi.waitFor(() => expect(said()).toMatch(/“letter” could not be opened: part of what was kept of it is missing or damaged/), { timeout: 5_000 });
    expect(get().documentId).toBe(open);
    // It is not held for nothing.
    expect((await navigator.locks.query()).held?.map(({ name }) => name)).toEqual([`em-pdf-document-${open}`]);
    await removeRecent(id);
    expect(library.get().recent?.map(recent => recent.id)).toEqual([open]);
  });

  it('because it is damaged or of a later release is in the list as such', async () => {
    await keep('letter');
    await tamper(documents => {
      documents.put({ id: 'later', version: 9, name: 'plan', savedAt: 5, work: 'here' });
      documents.put({ id: 'odd', version: 'x' });
    });
    await refreshRecent();
    expect(library.get().recent?.map(({ name, state }) => [name, state])).toEqual([
      ['letter', 'ready'],
      ['plan', 'newer'],
      ['Untitled', 'damaged'],
    ]);
    await removeAllRecent();
    expect(await libraryKeys()).toEqual([]);
  });
});

describe('removing', () => {
  it('that does not succeed is said, and what is there still is in the list', async () => {
    const id = await keep('letter');
    vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => {
      throw new Error('Not now.');
    });
    await removeRecent(id);
    expect(said()).toMatch(/could not be removed from this browser. Try again/);
    expect(library.get().recent?.map(recent => recent.id)).toEqual([id]);
  });
});
