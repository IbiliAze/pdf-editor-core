////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { isSameSnapshot, lastNid, looksOf, openDocument, snapshotOf, totalRotation, type DocumentStore, type Rect, type Snapshot } from '../../document';
import { boundsOf, commitSession, editor, isInFile, isSameTyped, kindOf, markKept, onSaved, onTyped, setKeeper, typedNow, type Typed } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { library, type NotKept } from './library';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { idsInUse } from '../domain/inUse';
import { hasProtected, LARGEST_MB, refusalOf, type Refusal } from '../domain/limits';
import { isDear, VERSION, type Work } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { isKeepingChosen } from '../infrastructure/choice';
import { holdDocument, openDocuments } from '../infrastructure/documentLock';
import { disconnect, NoRoomError, NothingKeptError, removeDocuments, saveDocument } from '../infrastructure/libraryDb';
import { pictureOf } from '../infrastructure/pagePicture';
import { listenToTabs, type TabNews, type Tabs } from '../infrastructure/tabs';
////////////////////////////////////////////////////////////////////////////////////////??

/** A change is written once nothing has changed for this long. */
const QUIET_MS = 1_500;
/** And after this long although it goes on, so that somebody who never pauses is not left with nothing. */
const LONGEST_MS = 10_000;
/** The first page of a document that was opened is drawn before its bytes are copied. */
const AFTER_OPENING_MS = 300;
/** When the browser had no room, it is not given a large document again with every keystroke. */
const RETRY_MS = 30_000;
/** Another document does not wait longer than this for the one before to be written. */
const PATIENCE_MS = 5_000;

/** The open document, and what is kept of it. */
interface Keeping {
  readonly id: string;
  /** As it was when it was opened, and what had become of the work in it by then. */
  readonly opened: Snapshot;
  readonly before: Work;
  /** Ends the hold that this tab has on it. */
  readonly release: Promise<(() => void) | null>;
  /** The files and pictures whose bytes are kept. Null while there is no record of it. */
  stored: Set<string> | null;
  /** As it was kept last. */
  kept: Snapshot | null;
  /** What was written of its work. Null when the record has to be written again although the document is the same. */
  work: Work | null;
  /** What is being typed beside its pages, as far as is known: it is forgotten before the document is left. */
  typed: Typed | null;
  /** The same as it was kept last. */
  keptTyped: Typed | null;
  /** Of the first page. Null until it is drawn. */
  picture: string | null;
  /** What the picture was drawn of. */
  pictured: string;
  /** Somebody removed it from this browser, so it is not put back while it is open. */
  isRemoved: boolean;
  /** How often it was begun to be written. A save that has to wait gives way to one that began after it. */
  saves: number;
  /** What was said about it. Each thing is said once. */
  readonly said: Set<NotKept>;
  /** Since when there is something to write. */
  changedAt: number | null;
  retryAt: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** What is known of a document that is about to be opened from what is kept. */
export type Expected = Pick<Keeping, 'stored' | 'before' | 'picture' | 'typed'> & { release: () => void };

let current: Keeping | null = null;
const expected = new Map<string, Expected>();
let tabs: Tabs | null = null;

export const expectDocument = (id: string, known: Expected): void => void expected.set(id, known);
export const expectNoLonger = (id: string): void => void expected.delete(id);
export const tellTabs = (news: TabNews): void => tabs?.tell(news);

// One thing at a time: what is written of a document depends on what was written before.
let last: Promise<unknown> = Promise.resolve();

/** Does this after everything that was asked for before it. */
export const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const done = last.then(work);
  last = done.catch(() => undefined);
  return done;
};

const isOpen = (doc: Keeping): boolean => current === doc;

const WORDS: Record<NotKept, string> = {
  protected: 'This document has a PDF in it that was protected, so it is not kept in this browser. Download it to keep your changes.',
  large: `This document is larger than ${LARGEST_MB} MB, so your changes are not kept in this browser. Download it to keep them.`,
  room: 'This browser has no room to keep your changes. Download the document to keep them, or remove some recent documents.',
  failed: 'Your changes could not be kept in this browser. Download the document to keep them.',
  removed: 'This document was removed from this browser in another tab, so your changes are no longer kept. Download it to keep them.',
};

/** Notes why the open document is not kept, and says it, once, when there is something to lose. */
const say = (doc: Keeping, why: NotKept, isWorthSaying: boolean): void => {
  if (!isOpen(doc)) return;
  library.set({ notKept: why });
  if (!isWorthSaying || doc.said.has(why)) return;
  doc.said.add(why);
  editor.get().notify(why === 'room' || why === 'failed' ? 'error' : 'info', WORDS[why]);
};

const isKeptNoMore = (doc: Keeping): void => {
  doc.stored = null;
  doc.kept = null;
  if (isOpen(doc)) markKept(null);
};

/** What there is to write: the document as it was at one moment, whatever has become of it until its turn comes. */
interface Moment {
  state: DocumentStore;
  typed: Typed | null;
  /** Of the document itself, whatever is being typed beside it. */
  work: Work;
}

const workOf = (doc: Keeping, now: Snapshot): Work => {
  if (doc.before === 'none' && isSameSnapshot(doc.opened, now)) return 'none';
  return isInFile(now) ? 'downloaded' : 'here';
};

const refuse = async (doc: Keeping, why: Refusal, moment: Moment): Promise<void> => {
  const wasKept = doc.stored !== null;
  // One that has grown too large leaves what was kept of it before. A protected one leaves nothing.
  if (why === 'protected' && wasKept) {
    await removeDocuments([doc.id]);
    isKeptNoMore(doc);
    changed({ removed: [doc.id] });
  }
  say(doc, why, wasKept || isDear(moment));
};

const momentOf = (doc: Keeping, state: DocumentStore, typed: Typed | null): Moment => ({ state, typed, work: workOf(doc, snapshotOf(state)) });
/** The open document as it is now. */
const momentNow = (doc: Keeping): Moment => {
  doc.typed = typedNow();
  return momentOf(doc, openDocument.get(), doc.typed);
};

/** The list is another one now, here and in the other tabs. */
export const changed = (news: TabNews = {}): void => {
  library.set(({ changes }) => ({ changes: changes + 1 }));
  tellTabs(news);
};

/** What is marked to be removed from the first page. */
const hiddenOn = ({ pages: [first], elements }: DocumentStore): Rect[] =>
  elements.flatMap(el => (el.pageId === first.id && kindOf(el)?.redacts ? (boundsOf(el) ?? []) : []));

/** What the picture shows, in short: another picture is needed when this is another one. */
const subjectOf = (state: DocumentStore): string =>
  JSON.stringify([state.pages[0].id, totalRotation(state.pages[0]), hiddenOn(state), looksOf(state.pages[0], state, false)]);

const write = async (doc: Keeping, moment: Moment, isLast: boolean): Promise<void> => {
  const { state, typed, work } = moment;
  if (doc.isRemoved || !library.get().isOn) return;
  const now = snapshotOf(state);
  const sources = Object.values(state.sources);
  // Asked before whether anything has changed: a protected file may have come in and been taken out again since the last save.
  if (doc.kept && isSameSnapshot(doc.kept, now) && isSameTyped(doc.keptTyped, typed) && doc.work === work && !hasProtected(sources)) {
    // What could not be kept was undone.
    if (isOpen(doc)) library.set({ notKept: null });
    return;
  }

  const inUse = idsInUse(
    now,
    [...sources, ...Object.values(state.assets)].map(({ id }) => id),
  );
  const ownSources = sources.filter(({ id }) => inUse.has(id));
  const ownAssets = Object.values(state.assets).filter(({ id }) => inUse.has(id));
  const files = [...ownSources, ...ownAssets];
  const bytes = files.reduce((sum, file) => sum + file.bytes.byteLength, 0);
  const refusal = refusalOf(sources, bytes);
  if (refusal) {
    await refuse(doc, refusal, moment);
    return;
  }

  // The old picture may show what was marked to be removed since, so it goes now, and not once there is a new one.
  if (doc.pictured !== subjectOf(state)) doc.picture = null;
  const stored = doc.stored ?? new Set<string>();
  const added = new Map(files.filter(({ id }) => !stored.has(id)).map(({ id, bytes: own }) => [id, own]));
  const turn = (doc.saves += 1);
  // Asked only when something may have to make room, and never when there is no time to wait for an answer.
  const open = added.size && !isLast ? await openDocuments() : new Set<string>();
  // The tab was left meanwhile, and what was written then is newer.
  if (doc.saves !== turn) return;
  const { isKept, gone } = await saveDocument({
    record: {
      id: doc.id,
      version: VERSION,
      name: state.fileName,
      pageCount: now.pages.length,
      bytes,
      savedAt: Date.now(),
      work,
      picture: doc.picture,
      sources: ownSources.map(({ id, name, pageCount, xfaOnly }) => ({ id, name, pageCount, xfaOnly })),
      assets: ownAssets.map(({ id, mime, width, height }) => ({ id, mime, width, height })),
      lastNid: lastNid(),
      ...(typed && { typed }),
    },
    snapshot: now,
    added,
    dropped: [...stored].filter(id => !inUse.has(id)),
    isNew: doc.stored === null,
    open,
    isLast,
  });
  // It was removed while it was being written, and goes with the next thing that is done.
  if (doc.isRemoved) return;
  if (!isKept) {
    doc.isRemoved = true;
    isKeptNoMore(doc);
    say(doc, 'removed', true);
    return;
  }
  doc.stored = inUse;
  doc.kept = now;
  doc.keptTyped = typed;
  doc.work = work;
  if (isOpen(doc)) {
    markKept(now, typed);
    library.set({ notKept: null, isBlocked: false });
  }
  changed(gone.length ? { removed: gone } : {});
  void drawPicture(doc, state);
};

/** Keeps a document as it is in this state. That it cannot be kept is said, and is no reason for anything else to stop. */
const save = async (doc: Keeping, moment: Moment, isLast = false): Promise<void> => {
  try {
    await write(doc, moment, isLast);
  } catch (error) {
    doc.retryAt = Date.now() + RETRY_MS;
    if (error instanceof NothingKeptError) library.set({ isBlocked: true });
    else if (error instanceof NoRoomError) say(doc, 'room', doc.stored !== null || isDear(moment));
    else say(doc, error instanceof DOMException && error.name === 'QuotaExceededError' ? 'room' : 'failed', true);
  }
};

const saveOpen = async (doc: Keeping): Promise<void> => {
  if (!isOpen(doc)) return;
  clearTimeout(doc.timer);
  doc.changedAt = null;
  await save(doc, momentNow(doc));
};

/** The picture of the first page is drawn when the page is another one than before, and never held up a save for it. */
const drawPicture = async (doc: Keeping, state: DocumentStore): Promise<void> => {
  const subject = subjectOf(state);
  if (doc.pictured === subject || !isOpen(doc)) return;
  doc.pictured = subject;
  const [first] = state.pages;
  const picture = await pictureOf(
    first,
    first.source.kind === 'pdf' ? state.sources[first.source.docId]?.pdfjs : undefined,
    hiddenOn(state),
    looksOf(first, state, false),
  );
  // Another one was asked for meanwhile, or the document is closed.
  if (doc.pictured !== subject || !isOpen(doc)) return;
  doc.picture = picture;
  doc.work = null;
  await inTurn(() => saveOpen(doc));
};

/** Has the open document written in a moment, or a moment after the next change. */
const writeSoon = (delay = QUIET_MS): void => {
  const doc = current;
  if (!doc || doc.isRemoved || !library.get().isOn) return;
  const now = Date.now();
  doc.changedAt ??= now;
  clearTimeout(doc.timer);
  const at = Math.max(Math.min(now + delay, doc.changedAt + LONGEST_MS), doc.retryAt);
  doc.timer = setTimeout(() => void inTurn(() => saveOpen(doc)), at - now);
};

/** The document that was open is written as it was when it was left, whatever has taken its place by then. */
const leave = (state: DocumentStore): void => {
  const doc = current;
  if (!doc) return;
  clearTimeout(doc.timer);
  const moment = momentOf(doc, state, doc.typed);
  current = null;
  markKept(null);
  library.set({ notKept: null });
  void inTurn(async () => {
    await save(doc, moment);
    (await doc.release)?.();
  });
};

const arrive = (state: DocumentStore): void => {
  const { documentId: id } = state;
  const known = expected.get(id);
  expected.delete(id);
  const opened = snapshotOf(state);
  current = {
    id,
    opened,
    before: known?.before ?? 'none',
    release: known ? Promise.resolve(known.release) : holdDocument(id),
    stored: known?.stored ?? null,
    kept: known?.stored ? opened : null,
    typed: known?.typed ?? null,
    keptTyped: known?.typed ?? null,
    // Opening it is using it, so it is written once although nothing has changed: it moves to the top of the list.
    work: null,
    picture: known?.picture ?? null,
    pictured: known?.picture ? subjectOf(state) : '',
    isRemoved: false,
    saves: 0,
    said: new Set(),
    changedAt: null,
    retryAt: 0,
  };
  markKept(current.kept, current.keptTyped);
  writeSoon(AFTER_OPENING_MS);
};

const follow = (state: DocumentStore, before: DocumentStore): void => {
  if (state.documentId !== before.documentId) {
    leave(before);
    if (state.documentId) arrive(state);
    return;
  }
  if (!current || (isSameSnapshot(state, before) && state.sources === before.sources)) return;
  if (state.sources !== before.sources && hasProtected(Object.values(state.sources))) {
    // What is kept of the document goes at once, also when the browser has just had no room for more of it.
    current.retryAt = 0;
    writeSoon(0);
  } else writeSoon();
};

/** Writes at once what is not written yet, with what is still being typed on a page: the tab may be gone in a moment. What is typed beside the pages is not finished by that, and is kept as it is. */
const writeNow = (): void => {
  const doc = current;
  if (!doc || doc.isRemoved || !library.get().isOn) return;
  if (!doc.stored) {
    // It was never kept, so there is nothing to add to, and what is being typed is left in peace.
    void inTurn(() => saveOpen(doc));
    return;
  }
  commitSession();
  clearTimeout(doc.timer);
  doc.changedAt = null;
  // Not in turn, which may come too late. The browser puts it after what it is writing now.
  void save(doc, momentNow(doc), true);
};

/** Documents are being removed. The open one, if it is among them, is not put back. */
export const forget = (ids: readonly string[] | 'all', { isSaid = false } = {}): void => {
  if (!current) return;
  // There may be room now.
  current.retryAt = 0;
  if (ids !== 'all' && !ids.includes(current.id)) return;
  clearTimeout(current.timer);
  current.isRemoved = true;
  isKeptNoMore(current);
  say(current, 'removed', isSaid);
};

/** They are gone. What was being written of the open one while it was asked for is gone with them. */
export const forgotten = (ids: readonly string[] | 'all'): void => {
  if (current && (ids === 'all' || ids.includes(current.id))) isKeptNoMore(current);
};

/** Keeps the open document from now on, also one that was removed: somebody has just asked for it. */
export const keepOpen = (): void => {
  if (!current) return;
  current.isRemoved = false;
  current.retryAt = 0;
  library.set({ notKept: null });
  writeSoon(0);
};

const hear = ({ removed }: TabNews): void => {
  if (removed) forget(removed, { isSaid: true });
  const isOn = isKeepingChosen();
  const wasOn = library.get().isOn;
  library.set(({ changes }) => ({ isOn, changes: changes + 1 }));
  if (isOn && !wasOn) keepOpen();
};

/** Keeps the open document in this browser for as long as the editor is there. */
export const startKeeping = (): (() => void) => {
  tabs = listenToTabs(hear);
  const patience = (): Promise<void> => new Promise(resolve => void setTimeout(resolve, PATIENCE_MS));
  const stops = [
    openDocument.subscribe(follow),
    onTyped(() => {
      if (!current) return;
      current.typed = typedNow();
      writeSoon();
    }),
    // Nothing in the document has changed by it, and the list says something else of it.
    onSaved(() => {
      if (current?.kept && current.work) writeSoon(0);
    }),
    setKeeper(async () => {
      const doc = current;
      if (doc) await Promise.race([inTurn(() => saveOpen(doc)), patience()]);
    }),
  ];
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') writeNow();
  };
  document.addEventListener('visibilitychange', onVisibility);
  // Not every browser says that a tab which is closed is hidden.
  window.addEventListener('pagehide', writeNow);
  window.addEventListener('beforeunload', writeNow);
  if (openDocument.get().documentId) arrive(openDocument.get());

  return () => {
    for (const stop of stops) stop();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', writeNow);
    window.removeEventListener('beforeunload', writeNow);
    clearTimeout(current?.timer);
    void current?.release.then(release => release?.());
    current = null;
    tabs?.close();
    tabs = null;
    disconnect();
  };
};
