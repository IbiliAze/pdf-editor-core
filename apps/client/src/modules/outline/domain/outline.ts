////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** How a reader shows a bookmark, as far as that is said. */
interface Look {
  /** What is under it is folded away at first. */
  closed?: true;
  bold?: true;
  italic?: true;
  color?: [red: number, green: number, blue: number];
}

/** A place on a page in the page's own units, as its file counts them, so it stays the same when the page is turned or cropped. */
export type Place = [left: number | null, top: number | null];

/** A bookmark as it is in a file. */
export interface Original extends Look {
  title: string;
  /** Counted from 0. Null when it leads nowhere, as a heading, or out of the document. */
  pageIndex: number | null;
  at?: Place;
  url?: string;
  children: Original[];
}

export interface Bookmark extends Look {
  id: string;
  title: string;
  pageId: string | null;
  at?: Place;
  url?: string;
  /** Its words were typed here, and did not come with the document. */
  own?: true;
  children: Bookmark[];
}

/** What is kept once somebody has changed the bookmarks. Until then they are as they came, and nothing of them is kept. */
export interface Outline {
  bookmarks: Bookmark[];
  /** The files whose own bookmarks are among them, or were. Those of a file that is added later come after them. */
  taken: string[];
}

declare module '../../document/domain/parts' {
  interface DocumentParts {
    outline?: Outline;
  }
}

/** The bookmarks of every file that is open, by its id. */
export type Originals = Readonly<Record<string, readonly Original[]>>;

/** No page has this name, so what leads to it is left out as what leads to a page that was taken out. */
const GONE = '';

const adopted = (originals: readonly Original[], docId: string, pageOf: (index: number) => string, path: string): Bookmark[] =>
  originals.map(({ pageIndex, children, ...rest }, i) => {
    // The same each time, so that a row keeps the focus when the bookmarks are kept for the first time.
    const id = `${path}/${i}`;
    return { ...rest, id, pageId: pageIndex === null ? null : pageOf(pageIndex), children: adopted(children, docId, pageOf, id) };
  });

/**
 * Without those that lead to a page which is not there: what is under them moves up in their place. A heading that leads
 * nowhere stays, unless nothing is left of what was under it.
 */
const present = (bookmarks: readonly Bookmark[], pageIds: ReadonlySet<string>): Bookmark[] =>
  bookmarks.flatMap(bookmark => {
    const children = present(bookmark.children, pageIds);
    const isEmptied = children.length === 0 && bookmark.children.length > 0 && bookmark.url === undefined;
    const stays = bookmark.pageId === null ? !isEmptied : pageIds.has(bookmark.pageId);
    return stays ? [{ ...bookmark, children }] : children;
  });

/** The bookmarks of a document with these pages: what was made of them here, and after that what came with files that were added since. */
export const bookmarksOf = (outline: Outline | undefined, originals: Originals, pages: readonly Page[]): Bookmark[] => {
  const first = new Map<string, string>();
  const docIds = new Set<string>();
  for (const { id, source } of pages) {
    if (source.kind !== 'pdf') continue;
    docIds.add(source.docId);
    const key = `${source.docId}/${source.pageIndex}`;
    // Of a page that is there twice, the first is meant.
    if (!first.has(key)) first.set(key, id);
  }
  const came = [...docIds]
    .filter(docId => !outline?.taken.includes(docId))
    .flatMap(docId => adopted(originals[docId] ?? [], docId, index => first.get(`${docId}/${index}`) ?? GONE, docId));
  return present([...(outline?.bookmarks ?? []), ...came], new Set(pages.map(({ id }) => id)));
};

/**
 * Those whose words were typed here, for a file from which something was removed. What is under one that came with the
 * document moves up in its place, and an address that came with it stays behind too.
 */
export const ownOnly = (bookmarks: readonly Bookmark[]): Bookmark[] =>
  bookmarks.flatMap(({ url: _url, ...bookmark }) => {
    const children = ownOnly(bookmark.children);
    return bookmark.own ? [{ ...bookmark, children }] : children;
  });

/**
 * For a file with some of the pages: what came with the document and leads to none of its pages may be about the others,
 * so it is left out.
 */
export const aboutItsPages = (bookmarks: readonly Bookmark[]): Bookmark[] =>
  bookmarks.flatMap(bookmark => {
    const children = aboutItsPages(bookmark.children);
    return bookmark.pageId !== null || bookmark.own || children.length > 0 ? [{ ...bookmark, children }] : [];
  });

export const countOf = (bookmarks: readonly Bookmark[]): number => bookmarks.reduce((sum, { children }) => sum + 1 + countOf(children), 0);

/** Does something to the list that this one is in, at its place there. */
const inItsList = (bookmarks: readonly Bookmark[], id: string, change: (list: Bookmark[], at: number) => Bookmark[]): Bookmark[] => {
  const at = bookmarks.findIndex(bookmark => bookmark.id === id);
  if (at >= 0) return change([...bookmarks], at);
  return bookmarks.map(bookmark => {
    const children = inItsList(bookmark.children, id, change);
    return children.some((child, i) => child !== bookmark.children[i]) || children.length !== bookmark.children.length ? { ...bookmark, children } : bookmark;
  });
};

export const findBookmark = (bookmarks: readonly Bookmark[], id: string): Bookmark | undefined => {
  for (const bookmark of bookmarks) {
    const found = bookmark.id === id ? bookmark : findBookmark(bookmark.children, id);
    if (found) return found;
  }
  return undefined;
};

export const renamed = (bookmarks: readonly Bookmark[], id: string, title: string): Bookmark[] =>
  inItsList(bookmarks, id, (list, at) => list.with(at, { ...list[at], title, own: true }));

/** Takes it out. What was under it moves up in its place. */
export const removed = (bookmarks: readonly Bookmark[], id: string): Bookmark[] =>
  inItsList(bookmarks, id, (list, at) => list.toSpliced(at, 1, ...list[at].children));

/** One place up or down among those beside it, with all that is under it. */
export const moved = (bookmarks: readonly Bookmark[], id: string, by: 1 | -1): Bookmark[] =>
  inItsList(bookmarks, id, (list, at) => (list[at + by] ? list.with(at, list[at + by]).with(at + by, list[at]) : list));

/** Puts it under the one before it, as the last of those. */
export const movedIn = (bookmarks: readonly Bookmark[], id: string): Bookmark[] =>
  inItsList(bookmarks, id, (list, at) => {
    const above = list.at(at - 1);
    if (at === 0 || !above) return list;
    const { closed: _closed, ...open } = above;
    return list.toSpliced(at - 1, 2, { ...open, children: [...above.children, list[at]] });
  });

const parentOf = (bookmarks: readonly Bookmark[], id: string): Bookmark | undefined => {
  for (const bookmark of bookmarks) {
    if (bookmark.children.some(child => child.id === id)) return bookmark;
    const found = parentOf(bookmark.children, id);
    if (found) return found;
  }
  return undefined;
};

/** Takes it out from under another, and puts it after that. */
export const movedOut = (bookmarks: readonly Bookmark[], id: string): Bookmark[] => {
  const parent = parentOf(bookmarks, id);
  const bookmark = parent?.children.find(child => child.id === id);
  if (!parent || !bookmark) return [...bookmarks];
  return inItsList(bookmarks, parent.id, (list, at) =>
    list.toSpliced(at, 1, { ...parent, children: parent.children.filter(child => child !== bookmark) }, bookmark),
  );
};

/** Which of the moves would change something. */
export const movesFor = (bookmarks: readonly Bookmark[], id: string): { up: boolean; down: boolean; in: boolean; out: boolean } => {
  const parent = parentOf(bookmarks, id);
  const list = parent?.children ?? bookmarks;
  const at = list.findIndex(bookmark => bookmark.id === id);
  return { up: at > 0, down: at >= 0 && at < list.length - 1, in: at > 0, out: parent !== undefined };
};

/** Puts a new one before the first that leads to a later page, so that the list goes on as the pages do. */
export const added = (bookmarks: readonly Bookmark[], bookmark: Bookmark, pages: readonly Page[]): Bookmark[] => {
  const place = new Map(pages.map(({ id }, index) => [id, index]));
  const own = place.get(bookmark.pageId ?? GONE) ?? pages.length;
  const later = bookmarks.findIndex(({ pageId }) => pageId !== null && (place.get(pageId) ?? -1) > own);
  return bookmarks.toSpliced(later < 0 ? bookmarks.length : later, 0, bookmark);
};
