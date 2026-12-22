//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FormField, Page, PageText } from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { PDFPageProxy, PageViewport } from '../infrastructure/pdfjs';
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
  read(pdfPage: PDFPageProxy, viewport: PageViewport, page: Page): Promise<Partial<PageContent>>;
}

export interface DocumentExtensions {
  readers: readonly PageReader[];
  /** Run when a document is closed or gives way to another: for what a context keeps of it outside the store. */
  forget: readonly (() => void)[];
}

export const NOTHING_READ: PageContent = { text: { lines: [], blocks: [] }, fields: [] };

let extensions: DocumentExtensions = { readers: [], forget: [] };

export const extendDocument = (given: DocumentExtensions): void => {
  extensions = given;
};

export const readPage = async (pdfPage: PDFPageProxy, viewport: PageViewport, page: Page): Promise<PageContent> => {
  let content = NOTHING_READ;
  for (const reader of extensions.readers) content = { ...content, ...(await reader.read(pdfPage, viewport, page)) };
  return content;
};

export const forgetDocument = (): void => {
  for (const forget of extensions.forget) forget();
};
