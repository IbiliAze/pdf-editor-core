////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a page of the site leaves (`apps/site/src/handover.ts`, which says why it is the bytes and not the `File`). */
interface LeftFile {
  readonly name: string;
  readonly bytes: ArrayBuffer;
  readonly leftAt: number;
}

const opened = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    // Without a version, so that it opens whichever is there.
    const request = indexedDB.open(HANDOVER.database);
    // None is there, so no file was left. It is not made only to be looked into.
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onsuccess = () => resolve(request.result);
    request.onerror = event => {
      event.preventDefault();
      reject(request.error ?? new Error('IndexedDB is not available.'));
    };
  });

/** Reads and deletes in one transaction, and answers once that is done, so that a file is never open and still kept. */
const taken = (database: IDBDatabase, isWanted: boolean, now: number): Promise<LeftFile | null> =>
  new Promise((resolve, reject) => {
    let found: LeftFile | null = null;
    const work = database.transaction(HANDOVER.store, 'readwrite');
    const files = work.objectStore(HANDOVER.store);
    const request = files.get(HANDOVER.key) as IDBRequest<LeftFile | undefined>;
    request.onsuccess = () => {
      const left = request.result;
      if (!left) return;
      // Either way from now: the clock may have been put back since.
      const isOld = Math.abs(now - left.leftAt) > HANDOVER.maxAgeMs;
      if (isWanted && !isOld) found = left;
      if (isWanted || isOld) files.delete(HANDOVER.key);
    };
    work.oncomplete = () => resolve(found);
    work.onabort = () => reject(work.error ?? new Error('The file could not be taken out.'));
  });

/**
 * The editor's half of the hand-over (`HANDOVER` in the contracts): the PDF that was dropped on a page of the site, taken
 * out of this browser's IndexedDB. One that was left behind is deleted whether a file is wanted or not. Null when there is
 * none to open, also where the browser keeps nothing.
 */
export const takeLeftFile = async (isWanted: boolean, now = Date.now()): Promise<File | null> => {
  try {
    const database = await opened();
    const left = await taken(database, isWanted, now).finally(() => database.close());
    return left && new File([left.bytes], left.name, { type: 'application/pdf' });
  } catch {
    return null;
  }
};
