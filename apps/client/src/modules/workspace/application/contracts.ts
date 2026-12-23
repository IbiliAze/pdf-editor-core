////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Icon } from '@eightmile/icons';
import type { Task } from '@pdf-editor/contracts';
import type { PDFDocument, PDFFont, PDFObject, PDFPage, PDFRef } from 'pdf-lib';
import type { ComponentType, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type {
  DocDecorations,
  DocumentParts,
  EditorElement,
  FontSpec,
  FormField,
  FormValue,
  ImageAsset,
  Line,
  MakeWay,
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

// Words: what a page says, for a file that holds nothing else.

/** Words that are seen in one row of a page as it is shown. Where they are is told in a frame that `angle` turns into place, as with a `Line`. */
export interface Words {
  text: string;
  x: number;
  width: number;
  baseline: number;
  /** Of the type. */
  size: number;
  bold?: boolean;
  /** In degrees, clockwise. 0 when it is not given. */
  angle?: number;
  /** The box they are set in, in the same frame, when it is not certain where in it they stand: whatever covers part of it may cover them. */
  within?: Rect;
}

/** Part of a page of which nothing can be seen any more, in such a frame. */
export interface HiddenArea extends Rect {
  angle?: number;
}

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
  /** Its width and its height belong together: it is resized by its corners alone, and never pulled out of shape. */
  inProportion?: boolean;
  /** Tied to the page's own text, so it cannot be dragged. */
  pinned?: boolean;
  /** Removes what lies beneath it, so its page leaves as a picture. */
  redacts?: boolean;
  /** Rewrites the page's own text, so on a redacted page it has to be in the picture. */
  pageText?: boolean;
  /** Written as a PDF annotation, which a picture of the page cannot hold. */
  annotation?: boolean;
  /** Whether somebody said something about it. Words cannot be pictured either: they go when a later redaction touches it. */
  speaks?: (el: E) => boolean;
  /** The field of a form that it is, to be filled in and searched as one that came with a file. */
  formField?: (el: E) => FormField;
  /** Copies that are about to be added to what is there: whatever has to be a thing's own, such as a name, is made new in them. */
  copied?: (copies: readonly E[], there: readonly EditorElement[]) => E[];
  /** The words it shows, row by row. A file of words has them and nothing else of it, so whatever shows words tells them. */
  words?: (el: E, state: Pick<ExportState, 'pages' | 'parts'> & TextLookup) => Words[];
  /** What it hides of whatever is drawn before it, so that a file of words does not tell what cannot be seen. */
  hides?: (el: E, state: Pick<ExportState, 'assets' | 'pages' | 'parts'> & TextLookup) => HiddenArea[];
  /** The pages it has words from. They are read before it is written, so that it tells none that nobody sees any more. */
  hasWordsFrom?: (el: E) => readonly string[];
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
  /** Works by dragging over the page, where a finger would otherwise scroll it. */
  draws?: boolean;
  /** Shows pages whole while it is in hand, with what their windows hide. */
  wholePage?: boolean;
  /** The kinds of element that can be selected, moved and resized with it in hand, as with the select tool. */
  arranges?: readonly string[];
}

/** `protect` is what covers or removes; `shapes` stand side by side, as icons alone. */
export type ToolGroup = 'text' | 'insert' | 'protect' | 'markup' | 'shapes' | 'page';

export interface ToolDef {
  id: string;
  label: string;
  icon: Icon;
  hint: string;
  group: ToolGroup;
  order: number;
  behaviour?: ToolBehaviour;
  /** It has a bar of its own at the foot of the desk that says what to do, so the hint is only said to a screen reader. */
  hasBar?: boolean;
  /** What somebody came to do that this tool does: the site's page for it opens the editor with the tool in hand. */
  task?: Task;
}

// The shell.

/** What stands beside the document: one at a time, on the right, or as a sheet on a phone. */
export interface PanelDef {
  id: string;
  label: string;
  icon: Icon;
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
  /** False for what is only a key. The palette offers the rest whenever it can be done, or when this says that it can. */
  listed?: false | (() => boolean);
  /** Other words that somebody may look for it by. */
  words?: string;
  /** Its place in the palette, 50 when it is not given. */
  order?: number;
  /** The site's page for this task opens the editor with it run. One that needs a document waits until there is one. */
  task?: Task;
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
  /** Mounted beside the pages, right after them for the keyboard: for what a tool asks in a `DeskFoot`. */
  over?: 'desk';
}

/** Something a context keeps at the foot of the sidebar, which can be folded to a rail of icons. */
export interface FootItem {
  name: string;
  order: number;
  Component: ComponentType<{ folded: boolean }>;
}

/** Something on the card that stands on the desk before a document does. */
export interface WelcomeItem {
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
  parts: DocumentParts;
  assets: Record<string, ImageAsset>;
  fileName: string;
}

/** What somebody asked of the file. A context adds what it offers by declaration merging, and a `DownloadField` to ask it. */
export interface ExportOptions {
  /** Which pages, and in what order. All of them when it is not given. */
  pageIds?: string[];
  /** What the download is called, without an extension: the document's own name when it is not given. A writer needs it for the names of the files inside a zip. */
  fileName?: string;
  flattenForms?: boolean;
  redactDpi?: number;
  password?: { userPassword: string; ownerPassword?: string };
  onProgress?: (message: string, fraction: number) => void;
  /** Hears what there is to know of the file once it is written, a whole sentence at a time. It is shown with the word that it was downloaded, and as a warning when somebody should do something about it. */
  tell?: (note: string, isWarning?: boolean) => void;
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
  /** The part of the page that will be seen, in the page as shown. `modelPage` is whole while a picture is made of it, whatever its crop. */
  window: Rect;
  state: ExportState;
  /** What the page in the file is turned by: 0 once it is a picture. */
  totalRotation: number;
  /** How many points one unit of the page in the file is: 1, but for plans and posters. A size as shown is divided by it. */
  unit: number;
  /** From the page as shown to the page in the file. */
  toPdf: (x: number, y: number) => [number, number];
  rectToPdf: (x: number, y: number, w: number, h: number) => { x: number; y: number; width: number; height: number };
  /** A font for `sample`: the document's own when it has every character, or else the family that stands in for it. */
  embedFont: (spec: FontSpec, sample?: string, original?: OriginalFont) => Promise<PDFFont>;
  /** Makes something once for the whole file, however many pages use it. */
  once: <T>(key: string, make: () => Promise<T>) => Promise<T>;
  /** Another page of the same file, for a link to it. */
  refForPage: (pageId: string) => PDFRef | undefined;
  /** What came with the page besides its content, such as the comments that were in its file, by the names that `annotationNames` gives. */
  annotations: ReadonlyMap<string, PDFObject>;
}

/** Pages whose form fields were taken off them while they were cut from the rest of their file. */
export interface CleanedPages {
  pageIds: Set<string>;
  /** `${pageId}\n${field name}` of every value that is in the page itself already. */
  filled: Set<string>;
  /** `${pageId}\n${name}` of whatever else came with a page and was left behind, by the names that `ExportCtx.annotations` has. */
  dropped: Set<string>;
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
  /** It is one page on its way to becoming a picture, and no file that anybody gets. */
  forPicture: boolean;
}

interface Step {
  name: string;
  /** Steps at the same place run in this order. */
  order: number;
}

export type ExportStep =
  /** Before anything is made of what is to be written: answers what of it is. */
  | (Step & { at: 'prepare'; run: (state: ExportState, options: ExportOptions, forPicture: boolean) => ExportState })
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

/** A file as it was written. The extension and the kind are given when they are not the exporter's own, as of an archive. */
export interface WrittenFile {
  /** A `Blob` for what is made piece by piece: a browser may keep one outside its memory, and a hundred pictures are more than a phone has. */
  bytes: Uint8Array | Blob;
  extension?: string;
  mime?: string;
}

/** A kind of file the document can be downloaded as. */
export interface Exporter {
  id: string;
  label: string;
  extension: string;
  mime: string;
  order: number;
  /** Said under the choice, when there is something to know before choosing it. */
  hint?: string;
  /** Holds all of the document, so that closing the tab after downloading it loses nothing. */
  whole?: boolean;
  /** Made of what was read off the pages, so every page that is asked for is read before it is written. */
  readsPages?: boolean;
  write: (state: ExportState, options: ExportOptions) => Promise<WrittenFile>;
}

export interface DownloadFieldProps {
  /** What was chosen so far. */
  options: ExportOptions;
  change: (patch: Partial<ExportOptions>) => void;
  /** The pages that are asked for, in the document's order. */
  pageIds: readonly string[];
}

/** Something the download dialog asks. */
export interface DownloadField {
  name: string;
  order: number;
  /** The kinds of file it is asked for. */
  exporters: readonly string[];
  Component: ComponentType<DownloadFieldProps>;
  /** Whether what was chosen will do. The download waits until it does. */
  ready?: (options: ExportOptions) => boolean;
  /** Whether the file that comes of it is for one use, such as printing, and does not stand for the document. The work in it is not saved then. */
  isForOneUse?: (options: ExportOptions) => boolean;
}

/** Words that a context puts on the pages besides its elements: the answers of a form, the numbers of the pages. */
export interface PageWords {
  name: string;
  /** Part of the page itself, so that what covers the page covers them. */
  beneath?: boolean;
  /** `index` and `total` count the pages of the file. */
  read: (state: ExportState, page: Page, index: number, total: number) => Words[];
}

/** What is being typed anywhere but on a page, such as an answer in a list. It is unfinished until somebody says otherwise, however often they look at another tab. */
export interface Typing {
  /** What it is, in the words of the question before it would be lost: “This document has …”. */
  called: string;
  /** All of it that somebody would miss, as plain data. Null when there is nothing. It is kept with the document, and is no part of it. */
  now: () => unknown;
  /** Calls back when that changes, but not when it is forgotten with its document. Answers how to stop. */
  onChange: (hear: () => void) => () => void;
  /** Goes on with what `now` gave, in a document that was opened again. The browser had it meanwhile, so it may be damaged. */
  takeBack: (kept: unknown) => Promise<void>;
  /** Takes it into the document, because somebody downloads that. */
  commit: () => void;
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
  footItems?: readonly FootItem[];
  welcomeItems?: readonly WelcomeItem[];
  downloadFields?: readonly DownloadField[];
  exporters?: readonly Exporter[];
  exportSteps?: readonly ExportStep[];
  picturer?: Picturer;
  pageReaders?: readonly PageReader[];
  pageWords?: readonly PageWords[];
  /** Changes what it has in the document so that another file can be added, in the same step. */
  makeWay?: MakeWay;
  typing?: Typing;
  /** How many edits there are in what it keeps beside the elements and the answers, for the bar over the document. */
  editsIn?: (parts: DocumentParts) => number;
  /** Forgets what it kept of a document that was closed. */
  onDocumentClosed?: () => void;
}
