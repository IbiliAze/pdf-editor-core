////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { forgetDocument, makeWayFor, NOTHING_READ, readPage, withKeptText } from './extensions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  completed,
  documentName,
  isSameSnapshot,
  nidsAbove,
  recorded,
  snapshotOf,
  totalRotation,
  type DocDecorations,
  type DocumentParts,
  type EditorElement,
  type FormField,
  type FormValue,
  type History,
  type ImageAsset,
  type Page,
  type PageText,
  type Snapshot,
  type StoredDocument,
} from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { openSource, reopenAsset, reopenSource, type SourceDoc } from '../infrastructure/openSource';
////////////////////////////////////////////////////////////////////////////////////////??

interface OpenDocument extends Snapshot, History {
  /** Which document this is, among all that this browser may keep. Each file that is opened is another one. Empty when none is open. */
  documentId: string;
  sources: Record<string, SourceDoc>;
  /** each page's text, by its id. Read when the page first comes into view, or is needed */
  pageText: Record<string, PageText>;
  /** each page's form fields, read with its text. They stay when it is turned, out of place until it is read again */
  formFields: Record<string, FormField[]>;
  assets: Record<string, ImageAsset>;
  fileName: string;
}

export interface DocumentStore extends OpenDocument {
  loading: boolean;

  /** Opens a file in place of what is open, which stays as it was when the file cannot be read. */
  openFile: (file: File, password?: string) => Promise<SourceDoc>;
  /** Opens a document that was put away, as it was, in place of what is open. That stays when this one cannot be read. */
  openStored: (stored: StoredDocument) => Promise<void>;
  /** Adds the pages of another file after a page, or at the end. Answers how many, which is none when another document was opened meanwhile. */
  addSource: (file: File, afterPageId?: string | null, password?: string) => Promise<number>;
  closeDocument: () => void;

  ensurePageText: (pageId: string) => Promise<void>;
  ensureAllPageText: (onProgress?: (done: number, total: number) => void) => Promise<void>;

  snapshot: () => Snapshot;
  /** Changes the document, as one step that undo takes back. */
  commit: (update: (s: Snapshot) => Snapshot) => void;
  /** Changes it with no step of its own: while something is typed or dragged. */
  setNow: (update: (s: Snapshot) => Snapshot) => void;
  /** Makes what is there now a step to go back to, before a row of `setNow`. */
  pushHistory: () => void;
  /** Whether there was a step to take back. */
  undo: () => boolean;
  redo: () => boolean;

  updateElement: (id: number, patch: (el: EditorElement) => EditorElement, live?: boolean) => void;
  setFormValue: (name: string, value: FormValue) => void;
  setDecorations: (patch: Partial<DocDecorations>) => void;
  /** Changes what contexts keep with the document, as one step. `undefined` takes a part away. */
  setParts: (patch: Partial<DocumentParts>) => void;

  addAsset: (asset: ImageAsset) => void;
}

const NOTHING_OPEN: OpenDocument = {
  documentId: '',
  sources: {},
  pages: [],
  pageText: {},
  formFields: {},
  assets: {},
  fileName: '',
  elements: [],
  formValues: {},
  decorations: {},
  parts: {},
  past: [],
  future: [],
};

const byId = <T extends { id: string }>(items: readonly T[]): Record<string, T> => Object.fromEntries(items.map(item => [item.id, item]));

/**
 * Pages that are being read now. Whoever asks for one of them waits for the same reading. Each document that is opened has
 * a list of its own: a page keeps its id when its document is opened again, and must not be given what was read before.
 */
let reading = new Map<string, Promise<void>>();

const letGoOf = (sources: readonly SourceDoc[]): void => {
  // It may be gone already, and there is nothing to do about it then.
  for (const { pdfjs } of sources) void Promise.resolve(pdfjs.destroy()).catch(() => undefined);
};

const letGo = ({ sources, assets }: OpenDocument): void => {
  letGoOf(Object.values(sources));
  for (const { url } of Object.values(assets)) URL.revokeObjectURL(url);
  reading = new Map();
  forgetDocument();
};

/** What was read off a page lies where the page had it, so it goes when the page is turned, and is read again. */
const withoutTurned = ({ pages, pageText }: OpenDocument, next: Snapshot): Partial<OpenDocument> => {
  if (next.pages === pages) return next;
  const angles = new Map(pages.map(page => [page.id, totalRotation(page)]));
  const turned = new Set(next.pages.filter(page => (angles.get(page.id) ?? totalRotation(page)) !== totalRotation(page)).map(page => page.id));
  return turned.size ? { ...next, pageText: Object.fromEntries(Object.entries(pageText).filter(([id]) => !turned.has(id))) } : next;
};

/** The document after a change, with the text of its pages as it is then. */
const changed = (state: OpenDocument, next: Snapshot): Partial<OpenDocument> => {
  const after = withoutTurned(state, next);
  if (next.parts === state.parts) return after;
  const read = after.pageText ?? state.pageText;
  const other = next.pages.flatMap(page => {
    const text = read[page.id] && withKeptText(read[page.id], page, next.parts);
    return text === read[page.id] ? [] : [[page.id, text] as const];
  });
  return other.length ? { ...after, pageText: { ...read, ...Object.fromEntries(other) } } : after;
};

/** Reads a page as it is turned now. One that is turned meanwhile is read again, and one that is gone is let go. */
const readInto = async (get: () => DocumentStore, set: (update: (s: DocumentStore) => Partial<DocumentStore>) => void, pageId: string): Promise<void> => {
  const ours = reading;
  const pageNow = (): Page | undefined => get().pages.find(({ id }) => id === pageId);
  const page = pageNow();
  if (!page || get().pageText[pageId]) return;
  let content = NOTHING_READ;
  try {
    const pdfjs = page.source.kind === 'pdf' ? get().sources[page.source.docId]?.pdfjs : undefined;
    if (page.source.kind === 'pdf' && pdfjs) {
      const pdfPage = await pdfjs.getPage(page.source.pageIndex + 1);
      content = await readPage(pdfPage, pdfPage.getViewport({ scale: 1, rotation: totalRotation(page) }), page, pdfjs);
    }
  } catch {
    // A page that cannot be read can still be shown, turned and drawn on.
  }
  const after = pageNow();
  if (!after || ours !== reading) return;
  if (totalRotation(after) !== totalRotation(page)) {
    await readInto(get, set, pageId);
    return;
  }
  const text = withKeptText(content.text, after, get().parts);
  set(s => ({ pageText: { ...s.pageText, [pageId]: text }, formFields: { ...s.formFields, [pageId]: content.fields } }));
};

/**
 * The open document: the files it is made of, its pages, what was read off them and what was added, with undo. It holds
 * bytes and live pdf.js objects and changes with every movement of a drag, which is why it is not in the Redux store
 * (docs/adrs/0005).
 */
export const useDocument = create<DocumentStore>()((set, get) => ({
  ...NOTHING_OPEN,
  loading: false,

  openFile: async (file, password) => {
    set({ loading: true });
    try {
      const { source, pages } = await openSource(file, password);
      letGo(get());
      set({ ...NOTHING_OPEN, documentId: documentName(), sources: { [source.id]: source }, pages, fileName: source.name });
      return source;
    } finally {
      set({ loading: false });
    }
  },

  openStored: async stored => {
    set({ loading: true });
    const sources: SourceDoc[] = [];
    try {
      for (const source of stored.sources) sources.push(await reopenSource(source));
      const { documentId, fileName, assets, lastNid = 0 } = stored;
      const snapshot = completed(stored.snapshot);
      nidsAbove(snapshot.elements.reduce((highest, { id }) => Math.max(highest, id), lastNid));
      letGo(get());
      set({ ...NOTHING_OPEN, ...snapshot, documentId, fileName, sources: byId(sources), assets: byId(assets.map(reopenAsset)) });
    } catch (error) {
      letGoOf(sources);
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  addSource: async (file, afterPageId, password) => {
    const { documentId } = get();
    const { source, pages: added } = await openSource(file, password);
    const withRoom = await makeWayFor(source);
    // Both take a while with a long file, and another document may be open by now.
    if (get().documentId !== documentId) {
      letGoOf([source]);
      return 0;
    }
    set(s => ({ sources: { ...s.sources, [source.id]: source } }));
    get().commit(before => {
      const s = withRoom(before);
      const at = afterPageId ? s.pages.findIndex(page => page.id === afterPageId) + 1 : s.pages.length;
      return { ...s, pages: [...s.pages.slice(0, at), ...added, ...s.pages.slice(at)] };
    });
    return added.length;
  },

  closeDocument: () => {
    letGo(get());
    set(NOTHING_OPEN);
  },

  ensurePageText: pageId => {
    const ours = reading;
    const underWay = ours.get(pageId);
    if (underWay) return underWay;
    const read = readInto(get, set, pageId).finally(() => ours.delete(pageId));
    ours.set(pageId, read);
    return read;
  },

  ensureAllPageText: async onProgress => {
    const { pages, ensurePageText } = get();
    for (const [n, page] of pages.entries()) {
      await ensurePageText(page.id);
      onProgress?.(n + 1, pages.length);
    }
  },

  snapshot: () => snapshotOf(get()),

  commit: update => {
    const before = snapshotOf(get());
    const next = update(before);
    if (!isSameSnapshot(before, next)) set({ ...changed(get(), next), ...recorded(get(), before) });
  },

  setNow: update => set(changed(get(), update(snapshotOf(get())))),

  pushHistory: () => set(recorded(get(), snapshotOf(get()))),

  undo: () => {
    const state = get();
    const before = state.past.at(-1);
    if (!before) return false;
    set({ ...changed(state, before), past: state.past.slice(0, -1), future: [...state.future, snapshotOf(state)] });
    return true;
  },

  redo: () => {
    const state = get();
    const next = state.future.at(-1);
    if (!next) return false;
    set({ ...changed(state, next), future: state.future.slice(0, -1), past: [...state.past, snapshotOf(state)] });
    return true;
  },

  updateElement: (id, patch, live) => {
    const apply = (s: Snapshot): Snapshot => ({ ...s, elements: s.elements.map(el => (el.id === id ? patch(el) : el)) });
    if (live) get().setNow(apply);
    else get().commit(apply);
  },

  setFormValue: (name, value) => get().commit(s => ({ ...s, formValues: { ...s.formValues, [name]: value } })),

  setDecorations: patch => get().commit(s => ({ ...s, decorations: { ...s.decorations, ...patch } })),

  setParts: patch => get().commit(s => ({ ...s, parts: { ...s.parts, ...patch } })),

  addAsset: asset => set(s => ({ assets: { ...s.assets, [asset.id]: asset } })),
}));

/** The document now, for a handler or for work that waits. */
export const openDocument = {
  get: useDocument.getState,
  set: useDocument.setState,
  subscribe: useDocument.subscribe,
};
