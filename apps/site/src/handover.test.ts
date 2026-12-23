// @vitest-environment node
////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { takeLeftFile } from '../../client/src/modules/workspace/infrastructure/handover';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { leaveFile, refusalOf, UnreadableFileError } from './handover';
////////////////////////////////////////////////////////////////////////////////////////??

const pdf = (words = '%PDF-1.7', name = 'lease.pdf') => new File([words], name, { type: 'application/pdf' });

const databases = async (): Promise<string[]> => (await indexedDB.databases()).map(({ name = '' }) => name);

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));

/** The site's half and the editor's, one after the other, as they run in a browser. */
describe('a file on its way to the editor', () => {
  it('arrives as it was, and is gone once it has', async () => {
    await leaveFile(pdf(), HANDOVER);
    const file = await takeLeftFile(true);
    expect([file?.name, file?.type, await file?.text()]).toEqual(['lease.pdf', 'application/pdf', '%PDF-1.7']);
    expect(await takeLeftFile(true)).toBeNull();
  });

  it('takes the place of one that was left before', async () => {
    await leaveFile(pdf('first', 'first.pdf'), HANDOVER);
    await leaveFile(pdf('second', 'second.pdf'), HANDOVER);
    expect(await (await takeLeftFile(true))?.text()).toBe('second');
    expect(await takeLeftFile(true)).toBeNull();
  });

  it('is not mistaken for one that was left before, when there is no room for it', async () => {
    await leaveFile(pdf('first', 'first.pdf'), HANDOVER);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('Full.', 'QuotaExceededError');
    });
    await leaveFile(pdf('second', 'second.pdf'), HANDOVER);
    expect(await takeLeftFile(true)).toBeNull();
    vi.restoreAllMocks();
  });

  it('waits for the editor that wants it, and not for ever', async () => {
    await leaveFile(pdf(), HANDOVER);
    expect(await takeLeftFile(false)).toBeNull();
    expect(await takeLeftFile(false, Date.now() + HANDOVER.maxAgeMs + 1000)).toBeNull();
    expect(await takeLeftFile(true)).toBeNull();
  });

  it('leaves no database behind in a browser where nothing was ever dropped', async () => {
    expect(await takeLeftFile(true)).toBeNull();
    expect(await databases()).toEqual([]);
    // And the site can still make it.
    await leaveFile(pdf(), HANDOVER);
    expect(await takeLeftFile(true)).toBeInstanceOf(File);
  });
});

describe('leaving a file', () => {
  it('is no fault where the browser keeps nothing: the editor asks for it again', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(leaveFile(pdf(), HANDOVER)).resolves.toBeUndefined();
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request: { error: null; onerror?: () => void } = { error: null };
        setTimeout(() => request.onerror?.());
        return request;
      },
    });
    await expect(leaveFile(pdf(), HANDOVER)).resolves.toBeUndefined();
  });

  it('is no fault where there is no room for it', async () => {
    const database = {
      close: vi.fn(),
      transaction: () => {
        const work: { error: null; onabort?: () => void; objectStore: () => object } = {
          error: null,
          objectStore: () => ({ put: () => setTimeout(() => work.onabort?.()) }),
        };
        return work;
      },
    };
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request: { result: object; onsuccess?: () => void } = { result: database };
        setTimeout(() => request.onsuccess?.());
        return request;
      },
    });
    await expect(leaveFile(pdf(), HANDOVER)).resolves.toBeUndefined();
    expect(database.close).toHaveBeenCalledOnce();
  });

  it('says so when the file itself cannot be read', async () => {
    const gone = Object.assign(pdf(), { arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotFoundError')) });
    await expect(leaveFile(gone, HANDOVER)).rejects.toBeInstanceOf(UnreadableFileError);
    expect(await databases()).toEqual([]);
  });
});

describe('what is not taken', () => {
  it('is anything but one PDF, and each refusal says what to do', () => {
    expect(refusalOf([pdf()])).toBeNull();
    expect(refusalOf([new File([''], 'SCAN.PDF')])).toBeNull();
    expect(refusalOf([])).toBe('That was not a file. Choose a file that ends in .pdf.');
    expect(refusalOf([pdf(), pdf()])).toBe('One PDF at a time. Open the first one, then add the others in the editor, under Pages.');
    expect(refusalOf([new File([''], 'letter.docx')])).toBe('Only PDF files can be opened here. Choose a file that ends in .pdf.');
  });

  it('is no PDF that a phone hands over under a name of its own', () => {
    expect(refusalOf([pdf('%PDF', 'document:1024')])).toBeNull();
  });
});
