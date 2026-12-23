////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////////??

/** An empty IndexedDB that keeps to the real rules of transactions. `setup.ts` takes it away again. */
export const installIndexedDb = (): void => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
};

/** The library's database as the browser has it, beside the connection of the editor. Null when there is none yet. */
export const openLibrary = (): Promise<IDBDatabase | null> =>
  new Promise(resolve => {
    const request = indexedDB.open('em-pdf-library');
    // It is not made only to be looked into.
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });

/** Every key that the library has, in both its stores: whatever is removed has to be gone from here. */
export const libraryKeys = async (): Promise<string[]> => {
  const database = await openLibrary();
  const found: string[] = [];
  if (!database) return found;
  for (const store of ['documents', 'blobs']) {
    const request = database.transaction(store).objectStore(store).getAllKeys();
    await new Promise(resolve => {
      request.onsuccess = resolve;
    });
    found.push(...request.result.map(String));
  }
  database.close();
  return found;
};

/**
 * As much of a page as the library listens to, for a test without one: whether its tab is in sight, and that it is being
 * closed. Pictures get an address, which node has no need for.
 */
export const installTab = (): { hide: () => void; show: () => void; close: () => void } => {
  const seen = new EventTarget();
  const frame = Object.assign(new EventTarget(), { requestAnimationFrame: (draw: () => void) => setTimeout(draw) });
  const page = { visibilityState: 'visible', addEventListener: seen.addEventListener.bind(seen), removeEventListener: seen.removeEventListener.bind(seen) };
  vi.stubGlobal('document', Object.assign(document, page));
  vi.stubGlobal('window', frame);
  const turn = (visibilityState: string) => () => {
    Object.assign(document, { visibilityState });
    seen.dispatchEvent(new Event('visibilitychange'));
  };
  return { hide: turn('hidden'), show: turn('visible'), close: () => void frame.dispatchEvent(new Event('pagehide')) };
};
