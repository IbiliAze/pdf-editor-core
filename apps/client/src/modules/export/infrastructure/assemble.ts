////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFArray, PDFDocument, PDFName, PDFNull, PDFObjectCopier, PDFPage, PDFPageLeaf, PDFPageTree, PDFRef, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { removedFrom, totalRotation, unrotatedSize, type Page, type SourceDoc } from '../../document';
import { registry, type CleanedPages, type ExportOptions, type ExportState, type ExportStrategy } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { leavesPagesOut, picturedPages } from '../application/strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { annotationsOn, ownComments } from './annotations';
import { groupsOf, Layers } from './layers';
import { scrubPage, type Scrubbed } from './scrub';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Assembled {
  out: PDFDocument;
  /** The page in the file, by the id of the page in the editor. */
  pdfPages: Map<string, PDFPage>;
  /** What came with each page besides its content, by the id of the page and then by what it was called in its own file. */
  annotations: Map<string, ReadonlyMap<string, PDFObject>>;
  strategy: ExportStrategy;
  cleaned: CleanedPages;
}

/** What lies on a page as it was put into the file, in the order that it had before: that is how each is known again. */
const known = (pdfPage: PDFPage, names: readonly string[]): ReadonlyMap<string, PDFObject> =>
  new Map((pdfPage.node.Annots()?.asArray() ?? []).flatMap((object, i) => (names[i] ? [[names[i], object] as const] : [])));

const namesOn = (pdfPage: PDFPage): string[] => annotationsOn(pdfPage).map(({ name }) => name);

/** How fine a redacted page's picture is, when nobody has said. */
const DEFAULT_DPI = 200;

const ANNOTS = PDFName.of('Annots');

/**
 * Gives each page lists of its own of what it is drawn from and of what is stuck on it. A file may name one list on
 * several pages, and whatever is put on one of them, or taken off, would be so on the others as well.
 */
const ownLists = (doc: PDFDocument): void => {
  const named = new Set<PDFObject>();
  const comments = new Set<PDFObject>();
  for (const page of doc.getPages()) {
    const { node } = page;
    for (const key of [ANNOTS, PDFName.of('Contents')]) {
      const [object, list] = [node.get(key), node.lookup(key)];
      if (!(object instanceof PDFRef) || !(list instanceof PDFArray)) continue;
      if (named.has(object)) node.set(key, list.clone(doc.context));
      named.add(object);
    }
    ownComments(page, comments);
  }
};

const load = async (source: SourceDoc): Promise<PDFDocument> => {
  const doc = await PDFDocument.load(source.bytes, { ignoreEncryption: true });
  // In a damaged file the list of what is stuck on a page may be something else. Readers take it for empty, and pdf-lib gives up the file.
  for (const { node } of doc.getPages()) if (node.has(ANNOTS) && !(node.lookup(ANNOTS) instanceof PDFArray)) node.delete(ANNOTS);
  ownLists(doc);
  return doc;
};

const turn = (pages: readonly Page[], pdfPages: Map<string, PDFPage>): void => {
  for (const page of pages) {
    try {
      pdfPages.get(page.id)?.setRotation(degrees(totalRotation(page)));
    } catch {
      // The source page's own rotation is malformed. It is left as it is.
    }
  }
};

/** `placeOf` says what there is already for something, and only the rest is copied. */
const copierOf = (from: PDFDocument, out: PDFDocument, placeOf: (object: PDFObject) => PDFObject | undefined): PDFObjectCopier => {
  const copier = PDFObjectCopier.for(from.context, out.context);
  const { copy } = copier;
  // It takes this way for everything that it comes to.
  copier.copy = <T extends PDFObject>(object: T): T => (placeOf(object) as T | undefined) ?? copy(object);
  return copier;
};

/**
 * Puts pages of a file into another one, or once more into its own. A link leads to the page that is in the file, and
 * what several pages share is there once. pdf-lib's own way would copy whatever a page leads to, and with another page
 * all that is on it, to where nobody sees it.
 */
const pagesInto = (out: PDFDocument, from: PDFDocument): ((index: number) => PDFPage) => {
  const { context } = out;
  const isOwn = out === from;
  const originals = from.getPages();
  const refs = new Set<PDFObject>(originals.map(({ ref }) => ref));
  /** Where each page is in the file, or will be. The first of two is the one that others lead to. */
  const places = new Map<PDFObject, PDFRef>();
  const placed = new Set<PDFRef>();
  const layers = new Set<PDFObject>(groupsOf(from));

  const placeOf = (object: PDFObject): PDFObject | undefined => {
    if (!(object instanceof PDFRef)) return undefined;
    if (refs.has(object)) {
      const place = places.get(object) ?? (isOwn ? object : context.nextRef());
      places.set(object, place);
      return place;
    }
    // A page that is in no list of pages is one that nobody was shown.
    const behind = from.context.lookup(object);
    if (!(behind instanceof PDFPageLeaf) && !(behind instanceof PDFPageTree)) return undefined;
    return isOwn ? object : PDFNull;
  };
  const once = copierOf(from, out, placeOf);

  /** The pages that a comment is on, for all that are something of their own. A box of a form belongs to its field, wherever it is. */
  let owners: Map<PDFObject, Set<PDFRef>> | undefined;
  const findOwners = (): Map<PDFObject, Set<PDFRef>> => {
    const found = new Map<PDFObject, Set<PDFRef>>();
    for (const page of originals) {
      for (const { object, dict } of annotationsOn(page)) {
        if (!(object instanceof PDFRef) || dict?.lookup(PDFName.of('Subtype')) === PDFName.of('Widget')) continue;
        found.set(object, (found.get(object) ?? new Set()).add(page.ref));
      }
    }
    return found;
  };

  /** A page that is there already. What it points at of itself is the new one's, and what is on other pages stays the one there is. */
  const again = (original: PDFPage): PDFPage => {
    owners ??= findOwners();
    const on = owners;
    const ref = context.nextRef();
    const copier = copierOf(from, out, object => {
      if (object === original.ref) return ref;
      const pages = on.get(object);
      if (layers.has(object) || (pages && !pages.has(original.ref))) return isOwn ? object : once.copy(object);
      return placeOf(object);
    });
    const node = copier.copy(original.node);
    context.assign(ref, node);
    return PDFPage.of(node, ref, out);
  };

  return index => {
    const original = originals[index];
    if (placed.has(original.ref)) return again(original);
    placed.add(original.ref);
    if (isOwn) return original;
    const ref = placeOf(original.ref) as PDFRef;
    const node = once.copy(original.node);
    context.assign(ref, node);
    return PDFPage.of(node, ref, out);
  };
};

/** Keeps the original file, with its pages in the order they were put in. */
export const keepOriginal = async (state: ExportState, order: readonly Page[]): Promise<Assembled> => {
  const pdfPages = new Map<string, PDFPage>();
  const annotations: Assembled['annotations'] = new Map();
  const [first] = order;
  const out = await load(state.sources[first.source.kind === 'pdf' ? first.source.docId : '']);
  const originals = out.getPages();
  const put = pagesInto(out, out);
  for (const page of order) {
    const index = page.source.kind === 'pdf' ? page.source.pageIndex : -1;
    if (!originals[index]) continue;
    const names = namesOn(originals[index]);
    const pdfPage = put(index);
    pdfPages.set(page.id, pdfPage);
    annotations.set(page.id, known(pdfPage, names));
  }
  for (let i = out.getPageCount() - 1; i >= 0; i -= 1) out.removePage(i);
  for (const pdfPage of pdfPages.values()) out.addPage(pdfPage);
  turn(order, pdfPages);
  return { out, pdfPages, annotations, strategy: 'inplace', cleaned: { pageIds: new Set(), filled: new Set(), dropped: new Set() } };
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
  const annotations: Assembled['annotations'] = new Map();
  const cleaned: CleanedPages = { pageIds: new Set(), filled: new Set(), dropped: new Set() };
  const pictured = new Set(
    picturedPages(
      state,
      order.map(page => page.id),
    ),
  );
  const copied = order.filter(page => !pictured.has(page.id));
  const sources = new Map<string, { doc: PDFDocument; cut: Map<number, Scrubbed> | null; put: (index: number) => PDFPage }>();
  const layers = new Layers(pictured.size > 0);

  const sourceOf = async (docId: string) => {
    const known = sources.get(docId);
    if (known) return known;
    const own = copied.filter(({ source }) => source.kind === 'pdf' && source.docId === docId);
    // A field that was taken away is still on its page, and would come along with it.
    const hasForm = own.some(page => state.formFields[page.id]?.length || removedFrom(page, state.parts).length);
    const doc = await load(state.sources[docId]);
    layers.take(doc);
    const cut = cleanAll || hasForm || leavesPagesOut(state, docId, copied) ? cutDown(state, doc, own) : null;
    const source = { doc, cut, put: pagesInto(out, doc) };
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
    const { doc, cut, put } = await sourceOf(docId);
    const { filled, names, dropped } = cut?.get(pageIndex) ?? { filled: [], names: namesOn(doc.getPage(pageIndex)), dropped: [] };
    const copy = put(pageIndex);
    pdfPages.set(page.id, out.addPage(copy));
    annotations.set(page.id, known(copy, names));
    if (!cut) continue;
    cleaned.pageIds.add(page.id);
    for (const field of filled) cleaned.filled.add(`${page.id}\n${field}`);
    for (const called of dropped) cleaned.dropped.add(`${page.id}\n${called}`);
  }

  layers.put(out);
  turn(copied, pdfPages);
  return { out, pdfPages, annotations, strategy: 'rebuild', cleaned };
};

/** Cuts the pages that are kept loose from the rest of their file. Answers what is left of each. */
const cutDown = (state: ExportState, doc: PDFDocument, pages: readonly Page[]): Map<number, Scrubbed> => {
  const cut = new Map<number, Scrubbed>();
  for (const page of pages) {
    if (page.source.kind !== 'pdf' || cut.has(page.source.pageIndex)) continue;
    const fields = state.formFields[page.id] ?? [];
    const knownFields = () => new Set(fields.flatMap(({ name, isOff }) => (isOff ? [] : [name])));
    const unseenBoxes = new Set(fields.flatMap(({ id, isOff }) => (isOff ? [id] : [])));
    const removedFields = removedFrom(page, state.parts);
    cut.set(page.source.pageIndex, scrubPage(doc, page.source.pageIndex, { formValues: state.formValues, knownFields, unseenBoxes, removedFields }));
  }
  return cut;
};
