////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFDocumentProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Original, Originals, Place } from '../domain/outline';
////////////////////////////////////////////////////////////////////////////////////////??

type Item = NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>[number];

export interface ReadOutline {
  bookmarks: Original[];
  /** Some lead to a page by its number, which is another page once the pages are in another order. */
  isByNumber: boolean;
}

const NONE: ReadOutline = { bookmarks: [], isByNumber: false };

const numberOrNull = (value: unknown): number | null => (typeof value === 'number' ? value : null);

/** Where on the page, by the ways a PDF has to say it. Nothing for those that show the whole page. */
const placeOf = ([, how, ...at]: readonly unknown[]): Place | undefined => {
  const name = (how as { name?: string } | null)?.name;
  let place: Place = [null, null];
  if (name === 'XYZ') place = [numberOrNull(at[0]), numberOrNull(at[1])];
  else if (name === 'FitH' || name === 'FitBH') place = [null, numberOrNull(at[0])];
  else if (name === 'FitV' || name === 'FitBV') place = [numberOrNull(at[0]), null];
  else if (name === 'FitR') place = [numberOrNull(at[0]), numberOrNull(at[3])];
  return place.some(value => value !== null) ? place : undefined;
};

const lookOf = ({ title, bold, italic, color, count, url }: Item): Omit<Original, 'pageIndex' | 'at' | 'children'> => {
  const rgb = [...color].map(value => value / 255);
  return {
    title,
    ...(bold && { bold }),
    ...(italic && { italic }),
    ...(rgb.some(Boolean) && { color: rgb as Original['color'] }),
    ...((count ?? 0) < 0 && { closed: true }),
    ...(url && { url }),
  };
};

const readFrom = async (pdfjs: PDFDocumentProxy): Promise<ReadOutline> => {
  let isByNumber = false;

  const leadsTo = async (dest: Item['dest']): Promise<Pick<Original, 'pageIndex' | 'at'>> => {
    try {
      const target: unknown = typeof dest === 'string' ? await pdfjs.getDestination(dest) : dest;
      if (!Array.isArray(target)) return { pageIndex: null };
      const [page] = target as unknown[];
      if (typeof page === 'number') isByNumber = true;
      const pageIndex = typeof page === 'number' ? page : await pdfjs.getPageIndex(page as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
      if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pdfjs.numPages) return { pageIndex: null };
      const at = placeOf(target);
      return at ? { pageIndex, at } : { pageIndex };
    } catch {
      // It names no page of this file. Its words are worth having all the same.
      return { pageIndex: null };
    }
  };

  const read = (items: readonly Item[]): Promise<Original[]> =>
    Promise.all(items.map(async item => ({ ...lookOf(item), ...(await leadsTo(item.dest)), children: await read(item.items as Item[]) })));

  const bookmarks = await read((await pdfjs.getOutline()) ?? []);
  return { bookmarks, isByNumber };
};

const known = new WeakMap<PDFDocumentProxy, Promise<ReadOutline>>();

/** The bookmarks that a file came with. None when they cannot be read, or the file is closed already. */
export const readOutline = (pdfjs: PDFDocumentProxy | null | undefined): Promise<ReadOutline> => {
  if (!pdfjs) return Promise.resolve(NONE);
  const read = known.get(pdfjs) ?? readFrom(pdfjs).catch(() => NONE);
  known.set(pdfjs, read);
  return read;
};

type Files = Readonly<Record<string, { pdfjs: PDFDocumentProxy | null }>>;

/** Those of several files, by the id of each. */
export const readOutlines = async (files: Files): Promise<Originals> =>
  Object.fromEntries(await Promise.all(Object.entries(files).map(async ([id, { pdfjs }]) => [id, (await readOutline(pdfjs)).bookmarks] as const)));

/** Whether some bookmark of these files leads to a page by its number, and not to the page itself. */
export const isAnyByNumber = async (files: Files): Promise<boolean> =>
  (await Promise.all(Object.values(files).map(({ pdfjs }) => readOutline(pdfjs)))).some(({ isByNumber }) => isByNumber);
