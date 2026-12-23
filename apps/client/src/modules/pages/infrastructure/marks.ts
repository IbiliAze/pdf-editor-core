////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { AnnotationFlags, PDFDict, PDFName, PDFNumber, PDFRef, PDFStream, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { fitAppearance, pagesSaid, type Matrix } from '../../document';
import type { ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { numbers, plainLook, type PlainLook } from './plainLook';
////////////////////////////////////////////////////////////////////////////////////////??

type Look = { look: PDFRef; at: Matrix } | { plain: PlainLook };

/**
 * What somebody marked on a page: the drawing that came with it, and where on the page that goes, or one made up for it.
 * `layer` is what it is shown and hidden with.
 */
export type Mark = Look & { layer?: PDFObject };

const kinds = (...names: string[]): ReadonlySet<PDFName | undefined> => new Set(names.map(name => PDFName.of(name)));

/** They open when they are pressed. On paper there is nothing to press. */
const FOR_THE_SCREEN = kinds('Link', 'Popup', 'Text');
/** Readers show these by a drawing, a picture or a font of their own when none came along. */
const MISSED = kinds('FreeText', 'Stamp', 'Caret');
const HIGHLIGHT = PDFName.of('Highlight');

const kindOf = (mark: PDFDict): PDFName | undefined => mark.lookupMaybe(PDFName.of('Subtype'), PDFName);

const isShown = (mark: PDFDict): boolean => {
  if (FOR_THE_SCREEN.has(kindOf(mark))) return false;
  const flags = mark.lookupMaybe(PDFName.of('F'), PDFNumber)?.asNumber() ?? 0;
  return !(flags & (AnnotationFlags.Hidden | AnnotationFlags.NoView));
};

/** The drawing that a mark brought along. */
const ownLook = (mark: PDFDict): { look: PDFRef; at: Matrix; drawing: PDFStream } | null => {
  const looks = mark.lookupMaybe(PDFName.of('AP'), PDFDict);
  const normal = looks?.lookup(PDFName.of('N'));
  const state = mark.lookupMaybe(PDFName.of('AS'), PDFName);
  const look = normal instanceof PDFDict ? state && normal.get(state) : looks?.get(PDFName.of('N'));
  const drawing = mark.context.lookup(look);
  if (!(look instanceof PDFRef) || !(drawing instanceof PDFStream)) return null;
  const matrix = numbers(drawing.dict.lookup(PDFName.of('Matrix')));
  const at = fitAppearance(
    numbers(drawing.dict.lookup(PDFName.of('BBox'))),
    (matrix.length === 6 ? matrix : [1, 0, 0, 1, 0, 0]) as Matrix,
    numbers(mark.lookup(PDFName.of('Rect'))),
  );
  return at && { look, at, drawing };
};

/** A highlight's drawing that says nothing of how it mixes with the page would hide the words. Readers do not go by it either. */
const isOpaque = (mark: PDFDict, { dict }: PDFStream): boolean => {
  const resources = dict.lookup(PDFName.of('Resources'));
  return kindOf(mark) === HIGHLIGHT && !(resources instanceof PDFDict && resources.has(PDFName.of('ExtGState')));
};

const readLook = (mark: PDFDict): Look | 'missing' | null => {
  if (!isShown(mark)) return null;
  const own = ownLook(mark);
  if (own && !isOpaque(mark, own.drawing)) return own;
  const plain = plainLook(mark);
  if (plain) return { plain };
  return own ?? (MISSED.has(kindOf(mark)) ? 'missing' : null);
};

const LAYER = PDFName.of('OC');

const readMark = (mark: PDFDict): Mark | 'missing' | null => {
  const look = readLook(mark);
  if (!look || look === 'missing') return look;
  // The name and not what it stands for: a reader knows a layer by its object.
  return { ...look, layer: mark.lookup(LAYER) instanceof PDFDict ? mark.get(LAYER) : undefined };
};

/** What others marked on the page, as it looks: a highlight, a stamp, a line. Whether something is missing is told apart. */
export const marksOn = ({ node }: PDFPage): { marks: Mark[]; isMissing: boolean } => {
  const annotations = node.Annots();
  const read = (annotations?.asArray() ?? []).map((_, i) => {
    const mark = annotations?.lookup(i);
    if (!(mark instanceof PDFDict)) return null;
    try {
      return readMark(mark);
    } catch (error) {
      // One that is broken is no reason to go without its page.
      console.warn('Could not read a mark', error);
      return 'missing';
    }
  });
  return { marks: read.filter(mark => mark !== null && mark !== 'missing'), isMissing: read.includes('missing') };
};

/** Says which pages come without some of their marks when they are laid on sheets. */
export const tellMissingMarks = async ({ pages, state, options }: ExportRun): Promise<void> => {
  if (!options.sheets) return;
  const found = pages
    .filter(({ page }) => marksOn(page).isMissing)
    .map(({ modelPage }) => state.pages.findIndex(({ id }) => id === modelPage.id) + 1)
    .sort((a, b) => a - b);
  if (!found.length) return;
  const where = `${found.length > 1 ? 'pages' : 'page'} ${pagesSaid(found)}`;
  options.tell?.(
    `Some marks on ${where} are missing from the sheets, because the file does not say what they look like. Choose one page per sheet to keep them.`,
    true,
  );
};
