////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Task } from '@pdf-editor/contracts';
import type { PDFDocument, PDFFont, PDFPage, PDFRef } from 'pdf-lib';
import type { ComponentType, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type {
  DocDecorations,
  EditorElement,
  FontSpec,
  FormField,
  FormValue,
  ImageAsset,
  Line,
  Page,
  PageReader,
  PageText,
  Point,
  Rect,
  SourceDoc,
  TextBlock,
  TextStyle,
} from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

// What a context may bring to the editor. It hands over one `Contribution`; the registry puts them together, and the
// shell and the exporter work through the registry alone.

// Elements: what can be added to a page.

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** The lines and paragraphs an element may be tied to, by id. */
export interface TextLookup {
  linesById: Record<string, Line>;
  blocksById: Record<string, TextBlock>;
}

export interface ElementEvents {
  pointerDown: (e: ReactPointerEvent, el: EditorElement) => void;
  doubleClick: (e: ReactMouseEvent, el: EditorElement) => void;
  resizePointerDown: (e: ReactPointerEvent, el: EditorElement, handle: ResizeHandle) => void;
}

/** An element as it is drawn on the screen. */
export interface RenderCtx extends TextLookup {
  zoom: number;
  tool: string;
  page: Page;
  selected: boolean;
  on: ElementEvents;
}

export interface ElementKind<E extends EditorElement = EditorElement> {
  type: E['type'];
  render: (el: E, ctx: RenderCtx) => ReactNode;
  /** Writes it into the PDF. */
  draw: (el: E, ctx: ExportCtx) => Promise<void>;
  /** Where it is on the page as shown: for selecting it, and for its handles. */
  bounds?: (el: E, lookup: TextLookup) => Rect | null;
  move?: (el: E, dx: number, dy: number) => E;
  resize?: (el: E, rect: Rect) => E;
  /** Its new coordinates when the page is turned, by so many degrees clockwise. */
  rotatePage?: (el: E, turn: (p: Point) => Point, degrees: number) => E;
  /** A double click on it. */
  open?: (el: E) => void;
  /** The type and the colour it is set in, for the style controls, and it again with some of that changed. */
  style?: (el: E, text: PageText | undefined) => Partial<TextStyle>;
  restyle?: (el: E, patch: Partial<TextStyle>, shown: TextStyle) => E;
  /** Tied to the page's own text, so it cannot be dragged. */
  pinned?: boolean;
  /** Removes what lies beneath it, so its page leaves as a picture. */
  redacts?: boolean;
  /** Rewrites the page's own text, so on a redacted page it has to be in the picture. */
  pageText?: boolean;
  /** Written as a PDF annotation, which a picture of the page cannot hold. */
  annotation?: boolean;
  /** Lower ones are drawn first. 0 when it is not given. */
  layer?: number;
}

// Sessions: something being typed on a page.

/** Each context adds its own by declaration merging, as with `ElementMap`. */
export interface SessionMap {}
export type EditSession = SessionMap[keyof SessionMap] & { kind: string };

export interface SessionKind<S extends EditSession = EditSession> {
  kind: S['kind'];
  /** Ends it and keeps what was typed. */
  commit: (session: S) => void;
  style?: (session: S) => TextStyle;
  restyle?: (session: S, patch: Partial<TextStyle>) => S;
}

// Tools: what the pointer does on a page.

export interface ToolCtx {
  page: Page;
  /** Where the pointer is, in the page's display units. */
  point: Point;
  event: ReactPointerEvent<HTMLElement>;
  canvas: HTMLCanvasElement | null;
}

export interface ToolBehaviour {
  pointerDown?: (ctx: ToolCtx) => void;
  pointerMove?: (ctx: ToolCtx) => void;
  pointerUp?: (ctx: ToolCtx) => void;
  /** A press on an element while this tool is in hand. True when it was dealt with; the page hears of it otherwise. */
  elementPointerDown?: (el: EditorElement, ctx: { page: Page; canvas: HTMLCanvasElement | null; event: ReactPointerEvent }) => boolean;
  cursor?: string;
}

export type ToolGroup = 'text' | 'insert' | 'annotate' | 'page';

export interface ToolDef {
  id: string;
  label: string;
  icon: string;
  hint: string;
  group: ToolGroup;
  order: number;
  behaviour?: ToolBehaviour;
  /** What somebody came to do that this tool does: the site's page for it opens the editor with the tool in hand. */
  task?: Task;
}

// The shell.

export interface PanelDef {
  id: string;
  label: string;
  /** What its button says it is for. */
  title: string;
  order: number;
  Component: ComponentType;
  task?: Task;
}

/** Part of a panel that several contexts share. */
export interface PanelSection {
  panel: string;
  name: string;
  order: number;
  Component: ComponentType;
}

export interface Command {
  id: string;
  label: string;
  /** Such as `mod+shift+z`, where `mod` is Cmd on a Mac and Ctrl elsewhere. */
  keys?: readonly string[];
  /** Works while something is being typed too. */
  whileTyping?: boolean;
  enabled?: () => boolean;
  run: () => void;
}

export interface PageLayerProps {
  page: Page;
  index: number;
  elements: EditorElement[];
  canvasRef: RefObject<HTMLCanvasElement | null>;
}

/** Drawn over every page. */
export interface PageLayer {
  name: string;
  order: number;
  Component: ComponentType<PageLayerProps>;
}

/** Mounted once and always: a dialog that opens itself, a card, a watcher that shows nothing. */
export interface Host {
  name: string;
  Component: ComponentType;
}

/** Something a context keeps in the top bar. */
export interface BarItem {
  name: string;
  order: number;
  Component: ComponentType;
}

// The export.

/** What a file is written from: the open document as it was when somebody asked for the file. */
export interface ExportState extends TextLookup {
  sources: Record<string, SourceDoc>;
  pages: Page[];
  elements: EditorElement[];
  formFields: Record<string, FormField[]>;
  formValues: Record<string, FormValue>;
  decorations: DocDecorations;
  assets: Record<string, ImageAsset>;
  fileName: string;
}

export interface ExportOptions {
  /** Which pages, and in what order. All of them when it is not given. */
  pageIds?: string[];
  flattenForms?: boolean;
  redactDpi?: number;
  password?: { userPassword: string; ownerPassword?: string };
  onProgress?: (message: string, fraction: number) => void;
}

/**
 * `inplace` keeps the original file's own objects, and with them its form, bookmarks and properties. `rebuild` writes a
 * new file and copies pages into it.
 */
export type ExportStrategy = 'inplace' | 'rebuild';

/** The font a PDF brought along, to set changed text in again. */
export interface OriginalFont {
  key: string;
  load: () => Promise<Uint8Array | null>;
}

/** One page of the file being written. */
export interface ExportCtx extends TextLookup {
  out: PDFDocument;
  page: PDFPage;
  modelPage: Page;
  state: ExportState;
  /** What the page in the file is turned by: 0 once it is a picture. */
  totalRotation: number;
  /** From the page as shown to the page in the file. */
  toPdf: (x: number, y: number) => [number, number];
  rectToPdf: (x: number, y: number, w: number, h: number) => { x: number; y: number; width: number; height: number };
  /** A font for `sample`: the document's own when it has every character, or else the family that stands in for it. */
  embedFont: (spec: FontSpec, sample?: string, original?: OriginalFont) => Promise<PDFFont>;
  /** Makes something once for the whole file, however many pages use it. */
  once: <T>(key: string, make: () => Promise<T>) => Promise<T>;
  /** Another page of the same file, for a link to it. */
  refForPage: (pageId: string) => PDFRef | undefined;
}

/** Pages whose form fields were taken off them while they were cut from the rest of their file. */
export interface CleanedPages {
  pageIds: Set<string>;
  /** `${pageId}\n${field name}` of every value that is in the page itself already. */
  filled: Set<string>;
}

export interface ExportRun {
  out: PDFDocument;
  state: ExportState;
  options: ExportOptions;
  strategy: ExportStrategy;
  /** In the order of the file. */
  pages: readonly ExportCtx[];
  /** Pages that are a picture now. */
  pictured: ReadonlySet<string>;
  cleaned: CleanedPages;
}

interface Step {
  name: string;
  /** Steps at the same place run in this order. */
  order: number;
}

export type ExportStep =
  /** The pages are in place, and nothing is drawn on them yet. */
  | (Step & { at: 'beforeDrawing'; run: (run: ExportRun) => Promise<void> })
  /** One page's elements have been drawn. */
  | (Step & { at: 'onPage'; run: (run: ExportRun, page: ExportCtx, index: number) => Promise<void> })
  /** Every page is done, and the file is about to be written. */
  | (Step & { at: 'finalize'; run: (run: ExportRun) => Promise<void> })
  /** The file is written. */
  | (Step & { at: 'postSave'; run: (bytes: Uint8Array, options: ExportOptions) => Promise<Uint8Array> });

export interface Raster {
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
}

/** Turns pages into pictures, because something on them has to be gone and not covered. There is one. */
export interface Picturer {
  /** Which of these pages. */
  pages: (state: Pick<ExportState, 'elements'>, pageIds: readonly string[]) => string[];
  /** `flattened` is a PDF of the one page, with everything that a redaction may cover drawn in. */
  picture: (state: ExportState, page: Page, dpi: number, flattened: Uint8Array) => Promise<Raster | null>;
}

/** A kind of file the document can be downloaded as. */
export interface Exporter {
  id: string;
  label: string;
  extension: string;
  mime: string;
  order: number;
  write: (state: ExportState, options: ExportOptions) => Promise<Uint8Array>;
}

/** Everything one context brings. */
export interface Contribution {
  name: string;
  // Each kind is checked where it is declared; here they are a list of different ones.
  elements?: readonly ElementKind<any>[];
  sessions?: readonly SessionKind<any>[];
  tools?: readonly ToolDef[];
  panels?: readonly PanelDef[];
  sections?: readonly PanelSection[];
  commands?: readonly Command[];
  pageLayers?: readonly PageLayer[];
  hosts?: readonly Host[];
  barItems?: readonly BarItem[];
  exporters?: readonly Exporter[];
  exportSteps?: readonly ExportStep[];
  picturer?: Picturer;
  pageReaders?: readonly PageReader[];
  /** Forgets what it kept of a document that was closed. */
  onDocumentClosed?: () => void;
}
