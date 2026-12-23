////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { inflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { createPages, type EditorElement, type FormField, type Page } from '../modules/document';
import type { ExportState } from '../modules/workspace';
////////////////////////////////////////////////////////////////////////////////////////??

export const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c =>
  c.charCodeAt(0),
);

/** The file as text, with every compressed stream inflated alongside. */
export const everything = (bytes: Uint8Array): string => {
  const raw = Buffer.from(bytes);
  let all = raw.toString('latin1');
  let i = 0;
  while ((i = raw.indexOf('stream', i)) >= 0) {
    let start = i + 6;
    if (raw[start] === 13) start += 1;
    if (raw[start] === 10) start += 1;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    try {
      all += inflateSync(raw.subarray(start, end)).toString('latin1');
    } catch {
      // Not compressed, so it is in the raw text already.
    }
    i = end + 9;
  }
  return all;
};

/** Whether the word is anywhere: plain, hex, or UTF-16 hex. */
export const contains = (bytes: Uint8Array, word: string): boolean => {
  const all = everything(bytes);
  const lower = all.toLowerCase();
  const hex = Buffer.from(word, 'latin1').toString('hex');
  const utf16 = [...word].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  return all.includes(word) || lower.includes(hex) || lower.includes(utf16);
};

export const bufferOf = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer as ArrayBuffer;

/** The state of an editor that has this document open. Its pages are called `p1`, `p2` and so on, and its source `s`. */
export const exportStateFor = async (doc: PDFDocument, extra: Partial<ExportState> = {}): Promise<ExportState> => {
  const saved = await doc.save({ useObjectStreams: false, updateFieldAppearances: false });
  const sizes = doc.getPages().map(page => ({ width: page.getWidth(), height: page.getHeight(), rotate: 0 }));
  const pages: Page[] = createPages('s', sizes).map((page, i) => ({ ...page, id: `p${i + 1}` }));
  return {
    // The export reads the bytes and never the pdf.js document.
    sources: { s: { id: 's', name: 'doc', bytes: bufferOf(saved), pdfjs: null as never, pageCount: sizes.length, encrypted: false } },
    pages,
    elements: [],
    linesById: {},
    blocksById: {},
    formFields: {},
    formValues: {},
    decorations: {},
    parts: {},
    assets: {},
    fileName: 'doc',
    ...extra,
  };
};

export const element = (value: object): EditorElement => value as EditorElement;

export const formField = (over: Partial<FormField>): FormField => ({
  id: 'f',
  pageId: 'p1',
  name: 'f',
  type: 'text',
  rect: { x: 50, y: 200, w: 200, h: 20 },
  defaultValue: '',
  readOnly: false,
  multiline: false,
  ...over,
});
