////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFNumber, PDFString, type PDFDocument, type PDFObject, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../modules/document';
////////////////////////////////////////////////////////////////////////////////////////??

/** A bookmark as a file may have it: `to` is a page counted from 0, or what the file says instead of one. */
export interface Entry {
  title: string;
  to?: number;
  /** How it leads there: by the page itself, by a name that is looked up in one of two places, through an action, or by the number of the page. */
  by?: 'page' | 'name' | 'oldName' | 'action' | 'number';
  at?: (string | number | null)[];
  more?: Record<string, unknown>;
  children?: Entry[];
}

/** Writes bookmarks into a file, as other programs do. */
export const bookmark = (doc: PDFDocument, entries: readonly Entry[]): void => {
  const { context, catalog } = doc;
  const names: PDFObject[] = [];
  const old = context.obj({});
  const pages = doc.getPages();

  const leadsTo = ({ title, to, by = 'page', at = ['Fit'] }: Entry): Record<string, unknown> => {
    if (to === undefined) return {};
    const place = context.obj([by === 'number' ? PDFNumber.of(to) : pages[to].ref, ...at]);
    if (by === 'action') return { A: { S: 'GoTo', D: place } };
    if (by === 'name') {
      names.push(PDFString.of(`to ${title}`), context.obj({ D: place }));
      return { Dest: PDFString.of(`to ${title}`) };
    }
    if (by === 'oldName') {
      old.set(PDFName.of(title.replaceAll(' ', '')), place);
      return { Dest: PDFName.of(title.replaceAll(' ', '')) };
    }
    return { Dest: place };
  };

  const write = (list: readonly Entry[], parent: PDFRef): Record<string, PDFRef> => {
    if (!list.length) return {};
    const refs = list.map(() => context.nextRef());
    list.forEach((entry, i) => {
      const { title, children = [], more = {} } = entry;
      const item = context.obj({
        Title: PDFHexString.fromText(title),
        Parent: parent,
        ...(i > 0 && { Prev: refs[i - 1] }),
        ...(refs[i + 1] && { Next: refs[i + 1] }),
        ...(children.length && { Count: children.length }),
        ...leadsTo(entry),
        ...write(children, refs[i]),
        ...more,
      } as never);
      context.assign(refs[i], item);
    });
    return { First: refs[0], Last: refs[refs.length - 1] };
  };

  const root = context.nextRef();
  context.assign(root, context.obj({ Type: 'Outlines', ...write(entries, root) }));
  catalog.set(PDFName.of('Outlines'), root);
  if (names.length) catalog.set(PDFName.of('Names'), context.obj({ Dests: { Names: names } } as never));
  if (old.keys().length) catalog.set(PDFName.of('Dests'), old);
};

type Item = Awaited<ReturnType<pdfjsLib.PDFDocumentProxy['getOutline']>>[number];

/** The bookmarks of a file as pdf.js reads them: each as its title and the first words of the page it leads to, with those under it in brackets. */
export const bookmarksIn = async (bytes: Uint8Array): Promise<string> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const said = async (dest: Item['dest']): Promise<string> => {
    const place = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!place) return '-';
    const index = typeof place[0] === 'number' ? place[0] : await doc.getPageIndex(place[0]);
    const { items } = await (await doc.getPage(index + 1)).getTextContent();
    const [first] = items;
    return first && 'str' in first ? first.str : `page ${index + 1}`;
  };
  const read = async (items: readonly Item[]): Promise<string> =>
    (
      await Promise.all(
        items.map(async ({ title, dest, items: under }) => `${title} > ${await said(dest)}${under.length ? ` (${await read(under as Item[])})` : ''}`),
      )
    ).join(', ');
  const all = await read((await doc.getOutline()) ?? []);
  await doc.destroy();
  return all;
};

/** One object of the outline after another, as the file has them. */
export const outlineObjects = (doc: PDFDocument): PDFDict[] => {
  const found: PDFDict[] = [];
  const walk = (parent: PDFDict): void => {
    for (let item = parent.lookup(PDFName.of('First')); item instanceof PDFDict; item = item.lookup(PDFName.of('Next'))) {
      found.push(item);
      walk(item);
    }
  };
  const root = doc.catalog.lookup(PDFName.of('Outlines'));
  if (root instanceof PDFDict) walk(root);
  return found;
};

/** What an array of a file holds, as words. */
export const wordsOf = (value: PDFObject | undefined): string => (value instanceof PDFArray ? value.asArray().join(' ') : String(value));
