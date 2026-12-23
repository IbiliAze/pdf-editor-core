////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import {
  indexOfPage,
  insertBlank as withBlank,
  movePages as moved,
  deletePages as without,
  openDocument,
  parsePageRange,
  rotatePages as turned,
  rotatePointForPage,
  sid,
  type EditorElement,
  type Page,
  type PAGE_SIZES,
} from '../../document';
import { download } from '../../export';
import { AT_REST, copiesOf, editor, insertPdf, kindOf } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { splitRanges } from '../domain/split';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Turns pages by a multiple of 90 degrees and carries what was added along. The document drops what was
 * read off them, to be read again at the new angle.
 */
export const rotatePages = (ids: readonly string[], delta: number): void => {
  if (!ids.length) return;
  openDocument.get().commit(s => {
    const before = new Map(s.pages.map(page => [page.id, page]));
    const elements = s.elements.map((el): EditorElement => {
      const from = ids.includes(el.pageId) ? before.get(el.pageId) : undefined;
      if (!from) return el;
      return kindOf(el)?.rotatePage?.(el, p => rotatePointForPage(p, delta, from.width, from.height), delta) ?? el;
    });
    return { ...s, pages: turned(s.pages, [...ids], delta), elements };
  });
};

/** Takes pages out, and what was added to them. The last page stays: a document has one. */
export const deletePages = (ids: readonly string[]): void => {
  if (!ids.length || ids.length >= openDocument.get().pages.length) return;
  openDocument.get().commit(s => ({ ...s, pages: without(s.pages, [...ids]), elements: s.elements.filter(el => !ids.includes(el.pageId)) }));
  editor.set(AT_REST);
};

export const movePages = (ids: readonly string[], toIndex: number): void =>
  openDocument.get().commit(s => ({ ...s, pages: moved(s.pages, [...ids], toIndex) }));

/** Puts a copy after each page, with what was added to it. A change to the page's own text belongs to that page and stays. */
export const duplicatePages = (ids: readonly string[]): void => {
  let last: string | null = null;
  openDocument.get().commit(s => {
    const originals: EditorElement[] = [];
    const pages = s.pages.flatMap((page): Page[] => {
      if (!ids.includes(page.id)) return [page];
      const copy: Page = { ...page, id: sid('p') };
      last = copy.id;
      for (const el of s.elements) if (el.pageId === page.id && !kindOf(el)?.pinned) originals.push({ ...el, pageId: copy.id });
      return [page, copy];
    });
    return { ...s, pages, elements: [...s.elements, ...copiesOf(originals, s.elements)] };
  });
  if (last) editor.set({ activePageId: last });
};

export const insertBlank = (afterId: string | null, size: 'same' | keyof typeof PAGE_SIZES): void => {
  let added = '';
  openDocument.get().commit(s => {
    const { pages, newId } = withBlank(s.pages, afterId && indexOfPage(s.pages, afterId) >= 0 ? afterId : null, size);
    added = newId;
    return { ...s, pages };
  });
  editor.set({ activePageId: added });
};

const nameWith = (suffix: string): string => `${openDocument.get().fileName || 'document'}-${suffix}`;

/** Downloads some of the pages as a PDF of their own, in the order they have here. */
export const extractPages = async (ids: readonly string[]): Promise<void> => {
  const pageIds = openDocument.get().pages.flatMap(({ id }) => (ids.includes(id) ? [id] : []));
  if (pageIds.length) await download([{ pageIds, fileName: nameWith('extract') }]);
};

/** Whether somebody is being asked where to split. */
export const useSplitting = create<{ open: boolean }>()(() => ({ open: false }));

/** Asks for another PDF, and puts its pages after this one. */
export const chooseInsertion = (afterPageId: string): void => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/pdf';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void insertPdf(file, afterPageId);
  };
  input.click();
};

/** Downloads a file for each range, or one for all of them. Pages are counted as they are shown, from 1. */
export const splitByRanges = async (ranges: string, separate: boolean): Promise<void> => {
  const { pages } = openDocument.get();
  const files = splitRanges(ranges, separate).flatMap(range => {
    const pageIds = parsePageRange(range, pages.length).map(index => pages[index].id);
    return pageIds.length ? [{ pageIds, fileName: nameWith(range.replace(/\s+/g, '')) }] : [];
  });
  if (files.length) await download(files);
  else editor.get().notify('error', 'That page range did not match any pages.');
};
