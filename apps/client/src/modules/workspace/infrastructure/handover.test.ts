////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { HANDOVER } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { takeLeftFile } from './handover';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * As much of IndexedDB as the hand-over uses: one database with one store, or none. What it answers comes later, as a
 * browser's does. The real rules of transactions are kept to by `apps/site/src/handover.test.ts`, which runs both halves.
 */
const fakeIndexedDb = (left?: Record<string, unknown>, { exists = true, fails = false, aborts = false } = {}) => {
  const files = new Map(left ? [[HANDOVER.key as string, left]] : []);
  const log: string[] = [];
  const later = (work: () => void): void => void setTimeout(work);
  const database = {
    close: () => log.push('closed'),
    transaction: (store: string, mode: string) => {
      log.push(`${mode} ${store}`);
      const work: Record<string, unknown> = { error: null };
      const get = (key: string) => {
        const request: { result?: unknown; onsuccess?: () => void } = {};
        later(() => {
          request.result = files.get(key);
          request.onsuccess?.();
          later(() => (work[aborts ? 'onabort' : 'oncomplete'] as () => void)());
        });
        return request;
      };
      return Object.assign(work, { objectStore: () => ({ get, delete: (key: string) => files.delete(key) }) });
    },
  };
  const open = (name: string) => {
    const request: Record<string, unknown> = { result: database, error: null };
    let isAborted = false;
    request.transaction = { abort: () => (isAborted = true) };
    later(() => {
      if (!exists) (request.onupgradeneeded as () => void)();
      if (fails || isAborted) (request.onerror as (event: unknown) => void)({ preventDefault: () => log.push('quiet') });
      else (request.onsuccess as () => void)();
    });
    log.push(`open ${name}`);
    return request;
  };
  vi.stubGlobal('indexedDB', { open });
  return { files, log };
};

const NOW = Date.UTC(2026, 11, 22, 9);
const aFile = (age = 0) => ({ name: 'lease.pdf', bytes: new TextEncoder().encode('%PDF-1.7').buffer, leftAt: NOW - age });

describe('a file that a page of the site left', () => {
  it('is taken out, and deleted in the same transaction', async () => {
    const { files, log } = fakeIndexedDb(aFile());
    const file = await takeLeftFile(true, NOW);
    expect(file).toBeInstanceOf(File);
    expect([file?.name, file?.type, await file?.text()]).toEqual(['lease.pdf', 'application/pdf', '%PDF-1.7']);
    expect(files.size).toBe(0);
    expect(log).toEqual([`open ${HANDOVER.database}`, `readwrite ${HANDOVER.store}`, 'closed']);
  });

  it('is deleted and not opened once it is too old, whether it is asked for or not', async () => {
    for (const isWanted of [true, false]) {
      const { files } = fakeIndexedDb(aFile(HANDOVER.maxAgeMs + 1));
      expect(await takeLeftFile(isWanted, NOW)).toBeNull();
      expect(files.size).toBe(0);
    }
  });

  it('is too old as well when the clock was put back since', async () => {
    const { files } = fakeIndexedDb(aFile(-HANDOVER.maxAgeMs - 1));
    expect(await takeLeftFile(false, NOW)).toBeNull();
    expect(files.size).toBe(0);
  });

  it('is left alone while it is on its way to another tab', async () => {
    const { files } = fakeIndexedDb(aFile(HANDOVER.maxAgeMs));
    expect(await takeLeftFile(false, NOW)).toBeNull();
    expect(files.size).toBe(1);
  });
});

describe('when there is nothing to take', () => {
  it('says so', async () => {
    fakeIndexedDb();
    expect(await takeLeftFile(true)).toBeNull();
  });

  it('makes no database only to look into it', async () => {
    const { log } = fakeIndexedDb(undefined, { exists: false });
    expect(await takeLeftFile(true)).toBeNull();
    expect(log).toEqual([`open ${HANDOVER.database}`, 'quiet']);
  });

  it('is no fault that the browser refuses IndexedDB, in any of the ways it does', async () => {
    fakeIndexedDb(aFile(), { fails: true });
    expect(await takeLeftFile(true, NOW)).toBeNull();
    const { log } = fakeIndexedDb(aFile(), { aborts: true });
    expect(await takeLeftFile(true, NOW)).toBeNull();
    expect(log).toContain('closed');
    vi.stubGlobal('indexedDB', undefined);
    expect(await takeLeftFile(true, NOW)).toBeNull();
  });
});
