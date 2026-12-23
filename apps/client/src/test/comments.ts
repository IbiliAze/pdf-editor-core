////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, type PDFObject, type PDFPage, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../modules/document';
import { readComments } from '../modules/review/infrastructure/readComments';
import type { FileComment } from '../modules/review/domain/fileComments';
////////////////////////////////////////////////////////////////////////////////////////??

/** Puts an annotation on a page as another program would, and answers which object it is. */
export const annotate = (page: PDFPage, value: Record<string, unknown>): PDFRef => {
  const { context } = page.doc;
  const strings = Object.fromEntries(
    Object.entries(value).map(([key, one]) => [key, typeof one === 'string' && !NAMES.has(key) ? PDFHexString.fromText(one) : one]),
  );
  const ref = context.register(context.obj({ Type: 'Annot', Rect: [50, 200, 70, 220], P: page.ref, ...strings } as never));
  page.node.addAnnot(ref);
  return ref;
};
/** What is a name in a PDF, and no string. */
const NAMES = new Set(['Subtype', 'RT', 'Name', 'IT']);

const context = (doc: PDFDocument) => doc.context;

/** The window of a comment, with words of its own. */
export const withPopup = (page: PDFPage, comment: PDFRef, value: Record<string, unknown> = {}): PDFRef => {
  const popup = annotate(page, { Subtype: 'Popup', Parent: comment, ...value });
  context(page.doc).lookup(comment, PDFDict).set(PDFName.of('Popup'), popup);
  return popup;
};

/** Everything that is stuck on a page of a file, as it is written there. */
export const annotationsIn = async (bytes: Uint8Array, page = 0): Promise<PDFDict[]> => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return (doc.getPage(page).node.Annots()?.asArray() ?? []).map(object => doc.context.lookup(object, PDFDict));
};

export const textIn = (dict: PDFDict, key: string): string | undefined => {
  const value: PDFObject | undefined = dict.lookup(PDFName.of(key));
  return value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : value?.toString();
};

/** The comments of a page as pdf.js reads them. */
export const commentsIn = async (bytes: Uint8Array, page = 0): Promise<readonly FileComment[]> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const { comments } = await readComments(doc, page);
  await doc.destroy();
  return comments;
};
