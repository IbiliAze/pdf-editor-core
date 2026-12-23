//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { DocumentParts, FormField, Page, PageText, Snapshot } from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { SourceDoc } from '../infrastructure/openSource';
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from '../infrastructure/pdfjs';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is known of a page once it has been read. */
export interface PageContent {
  text: PageText;
  fields: FormField[];
}

/**
 * Reads one thing off a page the first time it is needed: its text, its form. The context that knows how brings it, so
 * that this one knows neither. `viewport` is the page as it is shown, at scale 1.
 */
export interface PageReader {
  readonly name: string;
  read?(pdfPage: PDFPageProxy, viewport: PageViewport, page: Page, doc: PDFDocumentProxy): Promise<Partial<PageContent>>;
  /**
   * Adds the text that is kept with the document and is not in its file. It is asked again each time the parts change, with
   * what it answered before, so that a step that is taken back takes the text with it. The same object means the same text.
   */
  addTo?(text: PageText, page: Page, parts: DocumentParts): PageText;
}

/**
 * Asked before the pages of another file are added: what has to change in the document for it to come in beside what is
 * there. It is changed in the same step, so that undo takes back both.
 */
export type MakeWay = (source: SourceDoc) => Promise<(s: Snapshot) => Snapshot>;

export interface DocumentExtensions {
  readers: readonly PageReader[];
  makeWay?: readonly MakeWay[];
  /** Run when a document is closed or gives way to another: for what a context keeps of it outside the store. */
  forget: readonly (() => void)[];
}

export const NOTHING_READ: PageContent = { text: { lines: [], blocks: [] }, fields: [] };

let extensions: DocumentExtensions = { readers: [], forget: [] };

export const extendDocument = (given: DocumentExtensions): void => {
  extensions = given;
};

export const readPage = async (pdfPage: PDFPageProxy, viewport: PageViewport, page: Page, doc: PDFDocumentProxy): Promise<PageContent> => {
  let content = NOTHING_READ;
  for (const reader of extensions.readers) content = { ...content, ...(await reader.read?.(pdfPage, viewport, page, doc)) };
  return content;
};

/** The text of a page with what is kept of it in the document. */
export const withKeptText = (text: PageText, page: Page, parts: DocumentParts): PageText =>
  extensions.readers.reduce((sofar, reader) => reader.addTo?.(sofar, page, parts) ?? sofar, text);

export const makeWayFor: MakeWay = async source => {
  const changes = await Promise.all((extensions.makeWay ?? []).map(ask => ask(source)));
  return s => changes.reduce((sofar, change) => change(sofar), s);
};

export const forgetDocument = (): void => {
  for (const forget of extensions.forget) forget();
};
