////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, type PDFDocumentProxy } from '../../document';
import { buildPdf } from '../../export';
import type { ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

export interface AsNow {
  doc: PDFDocumentProxy;
  /** What could not be written, and is missing from the comparison with it. */
  missing: string[];
  close: () => Promise<void>;
}

const isEmpty = (kept: object): boolean => !Object.keys(kept).length;

/** The file that is open, when nothing was done to it: every page as it was and where it was. */
export const untouched = ({ sources, pages, elements, formValues, decorations, parts }: ExportState): PDFDocumentProxy | null => {
  const [first] = pages;
  if (first?.source.kind !== 'pdf' || elements.length || !isEmpty(formValues) || !isEmpty(decorations) || !isEmpty(parts)) return null;
  const { docId } = first.source;
  const own = sources[docId];
  const isAsItWas = pages.every(
    ({ source, rotation, crop }, i) => source.kind === 'pdf' && source.docId === docId && source.pageIndex === i && !rotation && !crop,
  );
  return isAsItWas && pages.length === own.pageCount ? own.pdfjs : null;
};

/**
 * The open document as somebody would get it if they downloaded it now, to be read and drawn like any other file. That is
 * how nothing of what a feature adds is forgotten, and nothing that a redaction took out is there.
 */
export const openAsNow = async (state: ExportState): Promise<AsNow> => {
  const own = untouched(state);
  // It is the editor's, which goes on showing it.
  if (own) return { doc: own, missing: [], close: async () => {} };
  const missing: string[] = [];
  const bytes = await buildPdf(state, { tell: (note, isMissing) => void (isMissing && missing.push(note)) });
  const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
  let closing: Promise<void> | null = null;
  return { doc, missing, close: () => (closing ??= doc.destroy()) };
};
