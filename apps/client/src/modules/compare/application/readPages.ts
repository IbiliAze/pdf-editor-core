////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { seenOfWords } from '../../convert/domain/seen';
import { openDocument, windowOf, type EditorElement, type Page, type PDFDocumentProxy, type Rect } from '../../document';
import { intoFrame } from '../../document/domain';
import { kindOf, type ExportState } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { readWords } from '../domain/readWords';
import { NOTHING, type Letter, type PageRead } from '../domain/word';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readLetters } from '../infrastructure/readLetters';
////////////////////////////////////////////////////////////////////////////////////////??

const lettersOf = async (doc: PDFDocumentProxy, index: number): Promise<{ width: number; height: number; letters: Letter[] }> => {
  const page = await doc.getPage(index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  const letters = await readLetters(doc, page);
  // What it was read from is not needed again, and on a long file it is a great deal.
  page.cleanup();
  return { width, height, letters };
};

/** Reads a page of a file. */
export const readFilePage = async (doc: PDFDocumentProxy, index: number): Promise<PageRead> => {
  const { width, height, letters } = await lettersOf(doc, index);
  return { width, height, redactions: [], ...readWords(letters) };
};

const isRedaction = (el: EditorElement): boolean => Boolean(kindOf(el)?.redacts);

/** Where somebody redacted something on a page, in the frame of what is shown of it. */
export const redactionsOn = (state: ExportState, page: Page): Rect[] => {
  const window = windowOf(page);
  const lookup = { linesById: state.linesById, blocksById: state.blocksById, assets: state.assets, pages: state.pages, parts: state.parts };
  return state.elements
    .filter(el => el.pageId === page.id && isRedaction(el))
    .flatMap(el => {
      const box = kindOf(el)?.bounds?.(el, lookup);
      return box ? [{ x: box.x - window.x, y: box.y - window.y, w: box.w, h: box.h }] : [];
    });
};

/** The document as it would be without its redactions, to find the words that stand beside them. */
export const withoutRedactions = (state: ExportState): ExportState => ({ ...state, elements: state.elements.filter(el => !isRedaction(el)) });

/** Further than any page reaches. */
const EVERYWHERE = { x: -1e9, y: -1e9, w: 2e9, h: 2e9 };

/** Whether a letter lies under one of these, by the rule by which the words of a document are saved as text. */
const isUnder = ({ text, from, to, size, angle }: Letter, areas: readonly Rect[]): boolean => {
  const [start, end] = [intoFrame(angle, from), intoFrame(angle, to)];
  return !seenOfWords({ text, x: Math.min(start.u, end.u), width: Math.abs(end.u - start.u), baseline: start.v, size, angle }, { areas, window: EVERYWHERE })
    .length;
};

/** A letter by its place alone. */
const isWithin = ({ from, to }: Letter, { x, y, w, h }: Rect): boolean => {
  const [u, v] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
  return u >= x && u <= x + w && v >= y && v <= y + h;
};

/** Whether it is the same letter in the same place, less than a point away. */
const isSameLetter = (one: Letter, other: Letter): boolean =>
  one.text === other.text && Math.abs(one.from.x - other.from.x) < 1 && Math.abs(one.from.y - other.from.y) < 1;

/**
 * Reads a page of the open document that has a redaction. In the file that is written it is a picture, with no words but
 * those that were put over it. So the others are read from the same document `bare` of its redactions, which nobody is shown.
 * Those that lie under one are hidden from here on: they are matched, and nobody can read them. A word that a redaction cuts
 * through is hidden as a whole, along with the hyphen that parts it at the end of a row: what is left of “liable” would be
 * told as “able”.
 */
export const readRedactedPage = async (doc: PDFDocumentProxy, bare: PDFDocumentProxy, index: number, redactions: readonly Rect[]): Promise<PageRead> => {
  const [{ width, height, letters: over }, { letters }] = [await lettersOf(doc, index), await lettersOf(bare, index)];
  // What was put on top is in both files, and somebody sees all of it.
  const under = letters.filter(letter => !over.some(other => isSameLetter(letter, other)));
  const covered = under.filter(letter => isUnder(letter, redactions));
  const { words: all } = readWords(under);
  const isCut = all.map(({ boxes }) => covered.some(letter => boxes.some(box => isWithin(letter, box))));
  const isParting = (i: number): boolean => all[i].key === '-' && !all[i].spaced && Boolean(all[i + 1]?.spaced);
  const cut = all.filter((_, i) => isCut[i] || (isParting(i) && isCut[i - 1])).flatMap(({ boxes }) => boxes);
  const areas = [...redactions, ...cut];
  const isHidden = (letter: Letter): boolean =>
    // A space has nothing to see, so it lies under something by its place alone.
    (letter.text.trim() ? isUnder(letter, redactions) : redactions.some(rect => isWithin(letter, rect))) || cut.some(box => isWithin(letter, box));
  const hidden = new Set(under.filter(isHidden));
  const words = readWords(
    [...under.map((letter): Letter => (hidden.has(letter) ? { ...letter, isHidden: true } : letter)), ...over],
    // What lies under the others is a picture, or nothing.
    redactions.filter(rect => ![...hidden].some(letter => letter.text.replaceAll(NOTHING, '').trim() && isWithin(letter, rect))),
  );
  return { width, height, redactions: areas, ...words };
};

/**
 * Reads what the editor has not read of the open document yet. Changed text is written over the line that it stood in, and in
 * a document that was opened again the pages that nobody has looked at since are not read. Without it a change would be missing.
 */
export const readUnread = async (signal: AbortSignal): Promise<void> => {
  const { pages, pageText, ensurePageText } = openDocument.get();
  for (const { id } of pages) {
    if (pageText[id]) continue;
    await ensurePageText(id);
    signal.throwIfAborted();
  }
};
