////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { EditorElement, Rect, TextStyle } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { nextZoom } from '../domain/zoom';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { EditSession } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Notice {
  type: 'error' | 'success' | 'info';
  msg: string;
}

/** A file that needs a password, and what to do once somebody has typed it. */
export interface LockedFile {
  file: File;
  wrongPassword: boolean;
  open: (password: string) => Promise<void>;
}

export interface EditorStore {
  tool: string;
  selectedIds: number[];
  /** What is being typed in, if anything. */
  session: EditSession | null;
  /** What is being drawn, before the pointer is let go. */
  liveDraw: EditorElement | null;
  /** The box that selects what it touches. */
  marquee: Rect | null;
  /** The type the next text is set in. */
  textStyle: TextStyle;

  zoom: number;
  fitMode: 'none' | 'width';
  panel: string | null;
  activePageId: string | null;
  notice: Notice | null;
  locked: LockedFile | null;

  setTool: (id: string) => void;
  setZoom: (zoom: number) => void;
  zoomStep: (direction: 1 | -1) => void;
  togglePanel: (id: string) => void;
  notify: (type: Notice['type'], msg: string) => void;
}

export const DEFAULT_TEXT_COLOR = '#111827';

/** Nothing selected, nothing typed in and nothing half drawn. */
export const AT_REST = { selectedIds: [], session: null, liveDraw: null } satisfies Partial<EditorStore>;

/** What the person is doing with the document: the tool in hand, what is selected, how it is shown. None of it is undone. */
export const useEditor = create<EditorStore>()((set, get) => ({
  ...AT_REST,
  tool: 'edittext',
  marquee: null,
  textStyle: { family: 'Arimo', bold: false, italic: false, size: 16, color: DEFAULT_TEXT_COLOR },

  zoom: 1.25,
  fitMode: 'none',
  panel: null,
  activePageId: null,
  notice: null,
  locked: null,

  setTool: tool => {
    if (get().tool !== tool) set({ tool, selectedIds: [], liveDraw: null, marquee: null });
  },
  setZoom: zoom => set({ zoom, fitMode: 'none' }),
  zoomStep: direction => get().setZoom(nextZoom(get().zoom, direction)),
  togglePanel: id => set(s => ({ panel: s.panel === id ? null : id })),
  notify: (type, msg) => set({ notice: { type, msg } }),
}));

/** The editor now, for a handler or for work that waits. */
export const editor = {
  get: useEditor.getState,
  set: useEditor.setState,
  subscribe: useEditor.subscribe,
};
