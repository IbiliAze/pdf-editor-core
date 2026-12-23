//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { toMakeRoom } from '../domain/limits';
import { isDear, isRecord, type KeptRecord } from '../domain/record';
import { isSameBytes } from '../domain/sameBytes';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The documents that are kept in this browser, and in it alone. `documents` has a small record of each, and `blobs` the bytes
 * of its files and pictures under `${document}/${file}`, with its snapshot beside them. So a change after a keystroke writes
 * the snapshot and never a file again, and the list of recent documents reads neither.
 *
 * Every change is one transaction: a tab that is closed in the middle of it leaves what was there before.
 */
const DATABASE = 'em-pdf-library';
const VERSION = 1;
const DOCUMENTS = 'documents';
const BLOBS = 'blobs';

const SNAPSHOT = 'snapshot';
const keyOf = (id: string, what: string): string => `${id}/${what}`;
/** Everything of one document. `0` is the sign that comes after `/`. */
const allOf = (id: string): IDBKeyRange => IDBKeyRange.bound(`${id}/`, `${id}0`, false, true);

/** The browser keeps nothing for this page, as in some private windows, or where its owner has told it not to. */
export class NothingKeptError extends Error {
  constructor(cause: unknown) {
    super('This browser keeps nothing for this page.', { cause });
  }
}

/** All that is kept has changes that are nowhere else, or is open, so that nothing can make room for one more. */
export class NoRoomError extends Error {}

/** Without a version it opens whichever is there: a later release may have made it. */
const openedAt = (version?: number): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, version);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DOCUMENTS, { keyPath: 'id' });
      request.result.createObjectStore(BLOBS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = event => {
      event.preventDefault();
      reject(request.error ?? new Error('IndexedDB is not available.'));
    };
  });

let connection: Promise<IDBDatabase> | null = null;

const connect = async (): Promise<IDBDatabase> => {
  const database = await openedAt(VERSION).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'VersionError') return openedAt();
    throw error;
  });
  if (![DOCUMENTS, BLOBS].every(store => database.objectStoreNames.contains(store))) throw new Error('The database is another one.');
  database.onclose = () => {
    connection = null;
  };
  // A later release waits for this one to let go before it can change the database.
  database.onversionchange = () => {
    database.close();
    connection = null;
  };
  return database;
};

/** One connection for as long as the editor is there, because a tab that is being closed has no time to make one. */
const connected = (): Promise<IDBDatabase> => {
  connection ??= connect().catch((error: unknown) => {
    // The next one who asks tries again.
    connection = null;
    throw new NothingKeptError(error);
  });
  return connection;
};

export const disconnect = (): void => {
  void connection?.then(
    database => database.close(),
    () => undefined,
  );
  connection = null;
};

/** What went wrong in a transaction that was given up here, and not by the browser. */
const faults = new WeakMap<IDBTransaction, unknown>();

const orGiveUp = (work: IDBTransaction, act: () => void): void => {
  try {
    act();
  } catch (error) {
    faults.set(work, error);
    work.abort();
  }
};

/** One transaction. It answers once all of it is done, and otherwise none of it is. */
const change = async <T>(mode: IDBTransactionMode, act: (documents: IDBObjectStore, blobs: IDBObjectStore, work: IDBTransaction) => () => T): Promise<T> => {
  const database = await connected();
  return new Promise((resolve, reject) => {
    const work = database.transaction([DOCUMENTS, BLOBS], mode);
    orGiveUp(work, () => {
      const answer = act(work.objectStore(DOCUMENTS), work.objectStore(BLOBS), work);
      work.oncomplete = () => resolve(answer());
    });
    work.onabort = () => reject(faults.get(work) ?? work.error ?? new Error('Nothing was kept.'));
  });
};

const then = <T>(request: IDBRequest<T>, go: (result: T) => void): void => {
  request.onsuccess = () => orGiveUp(request.transaction!, () => go(request.result));
};
/** The same for something that may be damaged. It is taken for nothing, and the transaction goes on. */
const thenIfReadable = <T>(request: IDBRequest<T>, go: (result: T | undefined) => void): void => {
  then(request, go);
  request.onerror = event => {
    event.preventDefault();
    event.stopPropagation();
    orGiveUp(request.transaction!, () => go(undefined));
  };
};

/** Every record as it lies there, by its id. One that cannot be read is there too, with nothing in it. */
export const listRecords = (): Promise<Map<string, unknown>> =>
  change('readonly', documents => {
    const records = new Map<string, unknown>();
    then(documents.getAllKeys(), ids => {
      for (const id of ids) thenIfReadable(documents.get(id), record => void records.set(String(id), record));
    });
    return () => records;
  });

export interface KeptParts {
  record: unknown;
  snapshot: unknown;
  /** The bytes of a file or a picture, by its id in the document. */
  bytesOf: (id: string) => unknown;
}

export const readDocument = (id: string): Promise<KeptParts> =>
  change('readonly', (documents, blobs) => {
    const found = new Map<string, unknown>();
    let record: unknown;
    thenIfReadable(documents.get(id), result => {
      record = result;
    });
    then(blobs.getAllKeys(allOf(id)), keys => {
      for (const key of keys) thenIfReadable(blobs.get(key), blob => void found.set(String(key), blob));
    });
    return () => ({ record, snapshot: found.get(keyOf(id, SNAPSHOT)), bytesOf: part => found.get(keyOf(id, part)) });
  });

export interface Saving {
  record: KeptRecord;
  snapshot: unknown;
  /** Bytes that are not there yet, by the id of their file or picture. */
  added: ReadonlyMap<string, ArrayBuffer>;
  /** Files and pictures that the document no longer has. */
  dropped: readonly string[];
  /** There is no record of it yet. One that there was and is no longer has been removed, by another tab, and stays so. */
  isNew: boolean;
  /** Documents that are open in some tab, and are not to make room for this one. */
  open: ReadonlySet<string>;
  /** The page may be gone in a moment: everything is handed over at once, without asking anything first. */
  isLast?: boolean;
}

/** Writes a document. Answers whether it is kept now, and which others had to go for it. */
export const saveDocument = ({ record, snapshot, added, dropped, isNew, open, isLast = false }: Saving): Promise<{ isKept: boolean; gone: string[] }> =>
  change('readwrite', (documents, blobs, work) => {
    let isKept = true;
    const gone: string[] = [];
    const remove = (id: string): void => {
      documents.delete(id);
      blobs.delete(allOf(id));
      gone.push(id);
    };
    const write = (): void => {
      documents.put(record);
      blobs.put(snapshot, keyOf(record.id, SNAPSHOT));
      for (const [id, bytes] of added) blobs.put(bytes, keyOf(record.id, id));
      for (const id of dropped) blobs.delete(keyOf(record.id, id));
    };
    /** The same file, opened before and never changed, is not worth a second place in the list. */
    const removeTwins = (records: unknown[]): void => {
      const [source] = record.sources;
      const bytes = record.work === 'none' && source && added.get(source.id);
      if (!isNew || !bytes) return;
      for (const { id, work: made, name, bytes: size, sources } of records.filter(isRecord).filter(other => !isDear(other))) {
        const [first] = sources;
        if (id === record.id || open.has(id) || made !== 'none' || name !== record.name || size !== record.bytes || !first) continue;
        thenIfReadable(blobs.get(keyOf(id, first.id)) as IDBRequest<unknown>, twin => {
          if (twin instanceof ArrayBuffer && isSameBytes(twin, bytes)) remove(id);
        });
      }
    };
    const makeRoom = (): void =>
      thenIfReadable(documents.getAll() as IDBRequest<unknown[]>, (records = []) => {
        const leaving = toMakeRoom(records, record, open);
        if (!leaving) throw new NoRoomError('No room.');
        for (const id of leaving) remove(id);
        write();
        removeTwins(records);
      });

    if (isLast) {
      write();
      work.commit?.();
    } else if (isNew) makeRoom();
    else
      then(documents.getKey(record.id), key => {
        isKept = key !== undefined;
        if (!isKept) return;
        if (added.size) makeRoom();
        else write();
      });
    return () => ({ isKept, gone });
  });

/** Removes documents, and every byte that was kept of them. */
export const removeDocuments = (ids: readonly string[]): Promise<void> =>
  change('readwrite', (documents, blobs) => {
    for (const id of ids) {
      documents.delete(id);
      blobs.delete(allOf(id));
    }
    return () => undefined;
  });

/** Removes all there is, also what no record names. */
export const removeEverything = (): Promise<void> =>
  change('readwrite', (documents, blobs) => {
    documents.clear();
    blobs.clear();
    return () => undefined;
  });
