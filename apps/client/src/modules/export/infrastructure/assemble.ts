////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { totalRotation, unrotatedSize, type Page, type SourceDoc } from '../../document';
import { registry, type CleanedPages, type ExportOptions, type ExportState, type ExportStrategy } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { leavesPagesOut, picturedPages } from '../application/strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { scrubPage } from './scrub';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Assembled {
  out: PDFDocument;
  /** The page in the file, by the id of the page in the editor. */
  pdfPages: Map<string, PDFPage>;
  strategy: ExportStrategy;
  cleaned: CleanedPages;
}

/** How fine a redacted page's picture is, when nobody has said. */
const DEFAULT_DPI = 200;

const load = (source: SourceDoc): Promise<PDFDocument> => PDFDocument.load(source.bytes, { ignoreEncryption: true });

const turn = (pages: readonly Page[], pdfPages: Map<string, PDFPage>): void => {
  for (const page of pages) {
    try {
      pdfPages.get(page.id)?.setRotation(degrees(totalRotation(page)));
    } catch {
      // The source page's own rotation is malformed. It is left as it is.
    }
  }
};

/** Keeps the original file, with its pages in the order they were put in. */
export const keepOriginal = async (state: ExportState, order: readonly Page[]): Promise<Assembled> => {
  const pdfPages = new Map<string, PDFPage>();
  const [first] = order;
  const out = await load(state.sources[first.source.kind === 'pdf' ? first.source.docId : '']);
  const originals = out.getPages();
  const used = new Set<number>();
  for (const page of order) {
    const index = page.source.kind === 'pdf' ? page.source.pageIndex : -1;
    if (!originals[index]) continue;
    const [pdfPage] = used.has(index) ? await out.copyPages(out, [index]) : [originals[index]];
    used.add(index);
    pdfPages.set(page.id, pdfPage);
  }
  for (let i = out.getPageCount() - 1; i >= 0; i -= 1) out.removePage(i);
  for (const pdfPage of pdfPages.values()) out.addPage(pdfPage);
  turn(order, pdfPages);
  return { out, pdfPages, strategy: 'inplace', cleaned: { pageIds: new Set(), filled: new Set() } };
};

const addPicture = async (
  state: ExportState,
  page: Page,
  position: number,
  out: PDFDocument,
  dpi: number,
  flatten: (page: Page) => Promise<Uint8Array>,
): Promise<PDFPage> => {
  const raster = await registry().picturer?.picture(state, page, dpi, await flatten(page));
  // A blank page in its place would pass for a finished redaction.
  if (!raster) throw new Error(`Page ${position} could not be turned into a picture, so it could not be redacted. Nothing was downloaded.`);
  const image = raster.mime === 'image/png' ? await out.embedPng(raster.bytes) : await out.embedJpg(raster.bytes);
  // The picture shows the page as it is turned on the screen, so this page is not turned again.
  const pdfPage = out.addPage([page.width, page.height]);
  pdfPage.drawImage(image, { x: 0, y: 0, width: page.width, height: page.height });
  return pdfPage;
};

/**
 * Writes a new file and copies pages into it. A source that leaves pages behind is cut down first, so that nothing of
 * them comes along. So is one with a form: a new file has no form for the fields to belong to, and left on the page they
 * would lie over the answers that are written there. `cleanAll` cuts down every source.
 */
export const rebuild = async (
  state: ExportState,
  order: readonly Page[],
  { redactDpi = DEFAULT_DPI, onProgress }: ExportOptions,
  cleanAll: boolean,
  flatten: (page: Page) => Promise<Uint8Array>,
): Promise<Assembled> => {
  const out = await PDFDocument.create();
  const pdfPages = new Map<string, PDFPage>();
  const cleaned: CleanedPages = { pageIds: new Set(), filled: new Set() };
  const pictured = new Set(
    picturedPages(
      state,
      order.map(page => page.id),
    ),
  );
  const copied = order.filter(page => !pictured.has(page.id));
  const sources = new Map<string, { doc: PDFDocument; filled: Map<number, Set<string>> | null }>();

  const sourceOf = async (docId: string) => {
    const known = sources.get(docId);
    if (known) return known;
    const own = copied.filter(({ source }) => source.kind === 'pdf' && source.docId === docId);
    const hasForm = own.some(page => state.formFields[page.id]?.length);
    const doc = await load(state.sources[docId]);
    const source = { doc, filled: cleanAll || hasForm || leavesPagesOut(state, docId, copied) ? cutDown(state, doc, own) : null };
    sources.set(docId, source);
    return source;
  };

  for (const [i, page] of order.entries()) {
    onProgress?.('Assembling pages…', (i / order.length) * 0.4);
    if (pictured.has(page.id)) {
      pdfPages.set(page.id, await addPicture(state, page, i + 1, out, redactDpi, flatten));
      continue;
    }
    if (page.source.kind === 'blank') {
      const { width, height } = unrotatedSize(page);
      pdfPages.set(page.id, out.addPage([width, height]));
      continue;
    }
    const { docId, pageIndex } = page.source;
    if (!state.sources[docId]) continue;
    const { doc, filled } = await sourceOf(docId);
    const [copy] = await out.copyPages(doc, [pageIndex]);
    pdfPages.set(page.id, out.addPage(copy));
    if (!filled) continue;
    cleaned.pageIds.add(page.id);
    for (const field of filled.get(pageIndex) ?? []) cleaned.filled.add(`${page.id}\n${field}`);
  }

  turn(copied, pdfPages);
  return { out, pdfPages, strategy: 'rebuild', cleaned };
};

/** Cuts the pages that are kept loose from the rest of their file. Answers which fields each now shows in itself. */
const cutDown = (state: ExportState, doc: PDFDocument, pages: readonly Page[]): Map<number, Set<string>> => {
  const filled = new Map<number, Set<string>>();
  for (const page of pages) {
    if (page.source.kind !== 'pdf' || filled.has(page.source.pageIndex)) continue;
    const knownFields = () => new Set((state.formFields[page.id] ?? []).map(field => field.name));
    filled.set(page.source.pageIndex, scrubPage(doc, page.source.pageIndex, { formValues: state.formValues, knownFields }));
  }
  return filled;
};
