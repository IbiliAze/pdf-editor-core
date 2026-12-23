////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The site's half of the hand-over (`HANDOVER` in the contracts): a PDF that is dropped here is put in IndexedDB, for the
 * editor to take out and delete. It goes nowhere else. `apps/client/src/modules/workspace/infrastructure/handover.ts` is the
 * other half, and `handover.test.ts` runs the two together.
 */
export interface LeftFile {
  readonly name: string;
  /** What is in it, and not the `File`: some browsers refuse to keep one of those, and lose it once its record is deleted. */
  readonly bytes: ArrayBuffer;
  readonly leftAt: number;
}

/**
 * Where the file is left. A page's server part passes it down: a value taken from the contracts here would bring the whole
 * package to the browser, schemas and all.
 */
export type Handover = Pick<typeof HANDOVER, 'database' | 'store' | 'key'>;

/** The file cannot be read any more: it was moved, or it is on a drive that has gone. */
export class UnreadableFileError extends Error {}

/** Why these files are not taken, in words that say what to do, or null when they are one PDF. */
export const refusalOf = (files: readonly File[]): string | null => {
  if (files.length === 0) return 'That was not a file. Choose a file that ends in .pdf.';
  if (files.length > 1) return 'One PDF at a time. Open the first one, then add the others in the editor, under Pages.';
  // A phone may hand over a file with its type and a name of its own making.
  return files.every(({ name, type }) => type === 'application/pdf' || /\.pdf$/i.test(name))
    ? null
    : 'Only PDF files can be opened here. Choose a file that ends in .pdf.';
};

const opened = ({ database, store }: Handover): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(database);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB is not available.'));
  });

/** One transaction with the files that are left. */
const change = (database: IDBDatabase, { store }: Handover, act: (files: IDBObjectStore) => void): Promise<void> =>
  new Promise((resolve, reject) => {
    const work = database.transaction(store, 'readwrite');
    act(work.objectStore(store));
    work.oncomplete = () => resolve();
    work.onabort = () => reject(work.error ?? new Error('The file could not be kept.'));
  });

/**
 * Leaves a file for the editor, in the place of one that was left before. A browser that keeps nothing, or has no room for
 * it, is no reason to stop: the editor then finds nothing and asks for the file again.
 */
export const leaveFile = async (file: File, handover: Handover): Promise<void> => {
  const bytes = await file.arrayBuffer().catch(() => {
    throw new UnreadableFileError();
  });
  try {
    const database = await opened(handover);
    try {
      // On its own and first: were there no room for this one, the editor would open the one from before.
      await change(database, handover, files => files.delete(handover.key));
      await change(database, handover, files => files.put({ name: file.name, bytes, leftAt: Date.now() } satisfies LeftFile, handover.key));
    } finally {
      database.close();
    }
  } catch {
    // As above.
  }
};
