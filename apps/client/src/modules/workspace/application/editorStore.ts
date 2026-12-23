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
  /** Which panel is open. `tools` is a phone's, where the tools have no sidebar to be in. */
  panel: string | null;
  /** The one that was open last, for the button that brings it back. */
  lastPanel: string;
  /** The tool that was just taken up, until it is used: what it does is said over the document. */
  introduced: string | null;
  helpOpen: boolean;
  paletteOpen: boolean;
  /** Whether the fields of a form lie on their pages to be filled in, or are only drawn there. */
  showFields: boolean;
  activePageId: string | null;
  /** How often a page was asked for. Each time it is brought into view, also when it is the active one already. */
  pageCalls: number;
  /** How far down that page the place is that was asked for, in its display units. Nothing for its beginning. */
  pageTop: number | undefined;
  notice: Notice | null;
  locked: LockedFile | null;

  setTool: (id: string) => void;
  setZoom: (zoom: number) => void;
  zoomStep: (direction: 1 | -1) => void;
  /** Brings a page into view, or the part of it that begins so far down, and makes it the active one. */
  showPage: (id: string, top?: number) => void;
  /** Null closes whatever is open. */
  openPanel: (id: string | null) => void;
  notify: (type: Notice['type'], msg: string) => void;
}

export const DEFAULT_TEXT_COLOR = '#111827';

/** The panels of the workspace's own. */
export const STYLE_PANEL = 'style';
export const TOOLS_PANEL = 'tools';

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
  lastPanel: STYLE_PANEL,
  introduced: null,
  helpOpen: false,
  paletteOpen: false,
  showFields: true,
  activePageId: null,
  pageCalls: 0,
  pageTop: undefined,
  notice: null,
  locked: null,

  setTool: tool => {
    if (get().tool !== tool) set({ tool, introduced: tool, selectedIds: [], liveDraw: null, marquee: null });
  },
  setZoom: zoom => set({ zoom, fitMode: 'none' }),
  zoomStep: direction => get().setZoom(nextZoom(get().zoom, direction)),
  showPage: (id, top) => set(({ pageCalls }) => ({ activePageId: id, pageCalls: pageCalls + 1, pageTop: top })),
  openPanel: id => set(id && id !== TOOLS_PANEL ? { panel: id, lastPanel: id } : { panel: id }),
  notify: (type, msg) => set({ notice: { type, msg } }),
}));

/** The editor now, for a handler or for work that waits. */
export const editor = {
  get: useEditor.getState,
  set: useEditor.setState,
  subscribe: useEditor.subscribe,
};
