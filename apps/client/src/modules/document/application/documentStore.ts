////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { forgetDocument, NOTHING_READ, readPage } from './extensions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  isSameSnapshot,
  recorded,
  snapshotOf,
  totalRotation,
  type DocDecorations,
  type EditorElement,
  type FormField,
  type FormValue,
  type History,
  type ImageAsset,
  type Page,
  type PageText,
  type Snapshot,
} from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { openSource, type SourceDoc } from '../infrastructure/openSource';
////////////////////////////////////////////////////////////////////////////////////////??

interface OpenDocument extends Snapshot, History {
  sources: Record<string, SourceDoc>;
  /** each page's text, by its id. Read when the page first comes into view, or is needed */
  pageText: Record<string, PageText>;
  /** each page's form fields, read with its text. They stay when it is turned, out of place until it is read again */
  formFields: Record<string, FormField[]>;
  fileName: string;
}

export interface DocumentStore extends OpenDocument {
  loading: boolean;
  assets: Record<string, ImageAsset>;

  /** Opens a file in place of what is open, which stays as it was when the file cannot be read. */
  openFile: (file: File, password?: string) => Promise<SourceDoc>;
  /** Adds the pages of another file after a page, or at the end. Answers how many. */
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

  addAsset: (asset: ImageAsset) => void;
}

const NOTHING_OPEN: OpenDocument = {
  sources: {},
  pages: [],
  pageText: {},
  formFields: {},
  fileName: '',
  elements: [],
  formValues: {},
  decorations: {},
  past: [],
  future: [],
};

const letGo = (sources: Record<string, SourceDoc>): void => {
  // It may be gone already, and there is nothing to do about it then.
  for (const { pdfjs } of Object.values(sources)) void Promise.resolve(pdfjs.destroy()).catch(() => undefined);
  forgetDocument();
};

/** Pages that are being read now. Whoever asks for one of them waits for the same reading. */
const reading = new Map<string, Promise<void>>();

/** What was read off a page lies where the page had it, so it goes when the page is turned, and is read again. */
const withoutTurned = ({ pages, pageText }: OpenDocument, next: Snapshot): Partial<OpenDocument> => {
  if (next.pages === pages) return next;
  const angles = new Map(pages.map(page => [page.id, totalRotation(page)]));
  const turned = new Set(next.pages.filter(page => (angles.get(page.id) ?? totalRotation(page)) !== totalRotation(page)).map(page => page.id));
  return turned.size ? { ...next, pageText: Object.fromEntries(Object.entries(pageText).filter(([id]) => !turned.has(id))) } : next;
};

/** Reads a page as it is turned now. One that is turned meanwhile is read again, and one that is gone is let go. */
const readInto = async (get: () => DocumentStore, set: (update: (s: DocumentStore) => Partial<DocumentStore>) => void, pageId: string): Promise<void> => {
  const pageNow = (): Page | undefined => get().pages.find(({ id }) => id === pageId);
  const page = pageNow();
  if (!page || get().pageText[pageId]) return;
  let content = NOTHING_READ;
  try {
    const pdfjs = page.source.kind === 'pdf' ? get().sources[page.source.docId]?.pdfjs : undefined;
    if (page.source.kind === 'pdf' && pdfjs) {
      const pdfPage = await pdfjs.getPage(page.source.pageIndex + 1);
      content = await readPage(pdfPage, pdfPage.getViewport({ scale: 1, rotation: totalRotation(page) }), page);
    }
  } catch {
    // A page that cannot be read can still be shown, turned and drawn on.
  }
  const after = pageNow();
  if (!after) return;
  if (totalRotation(after) !== totalRotation(page)) {
    await readInto(get, set, pageId);
    return;
  }
  set(s => ({ pageText: { ...s.pageText, [pageId]: content.text }, formFields: { ...s.formFields, [pageId]: content.fields } }));
};

/**
 * The open document: the files it is made of, its pages, what was read off them and what was added, with undo. It holds
 * bytes and live pdf.js objects and changes with every movement of a drag, which is why it is not in the Redux store
 * (docs/adrs/0005).
 */
export const useDocument = create<DocumentStore>()((set, get) => ({
  ...NOTHING_OPEN,
  loading: false,
  assets: {},

  openFile: async (file, password) => {
    set({ loading: true });
    try {
      const { source, pages } = await openSource(file, password);
      letGo(get().sources);
      set({ ...NOTHING_OPEN, sources: { [source.id]: source }, pages, fileName: source.name });
      return source;
    } finally {
      set({ loading: false });
    }
  },

  addSource: async (file, afterPageId, password) => {
    const { source, pages: added } = await openSource(file, password);
    set(s => ({ sources: { ...s.sources, [source.id]: source } }));
    get().commit(s => {
      const at = afterPageId ? s.pages.findIndex(page => page.id === afterPageId) + 1 : s.pages.length;
      return { ...s, pages: [...s.pages.slice(0, at), ...added, ...s.pages.slice(at)] };
    });
    return added.length;
  },

  closeDocument: () => {
    letGo(get().sources);
    set(NOTHING_OPEN);
  },

  ensurePageText: pageId => {
    const underWay = reading.get(pageId);
    if (underWay) return underWay;
    const read = readInto(get, set, pageId).finally(() => reading.delete(pageId));
    reading.set(pageId, read);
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
    if (!isSameSnapshot(before, next)) set({ ...withoutTurned(get(), next), ...recorded(get(), before) });
  },

  setNow: update => set(withoutTurned(get(), update(snapshotOf(get())))),

  pushHistory: () => set(recorded(get(), snapshotOf(get()))),

  undo: () => {
    const state = get();
    const before = state.past.at(-1);
    if (!before) return false;
    set({ ...withoutTurned(state, before), past: state.past.slice(0, -1), future: [...state.future, snapshotOf(state)] });
    return true;
  },

  redo: () => {
    const state = get();
    const next = state.future.at(-1);
    if (!next) return false;
    set({ ...withoutTurned(state, next), future: state.future.slice(0, -1), past: [...state.past, snapshotOf(state)] });
    return true;
  },

  updateElement: (id, patch, live) => {
    const apply = (s: Snapshot): Snapshot => ({ ...s, elements: s.elements.map(el => (el.id === id ? patch(el) : el)) });
    if (live) get().setNow(apply);
    else get().commit(apply);
  },

  setFormValue: (name, value) => get().commit(s => ({ ...s, formValues: { ...s.formValues, [name]: value } })),

  setDecorations: patch => get().commit(s => ({ ...s, decorations: { ...s.decorations, ...patch } })),

  addAsset: asset => set(s => ({ assets: { ...s.assets, [asset.id]: asset } })),
}));

/** The document now, for a handler or for work that waits. */
export const openDocument = {
  get: useDocument.getState,
  set: useDocument.setState,
  subscribe: useDocument.subscribe,
};
