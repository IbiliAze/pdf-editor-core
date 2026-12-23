////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, sid, totalRotation, useDocument, type Page } from '../../document';
import { editor, pageInView } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { added, bookmarksOf, moved, movedIn, movedOut, removed, renamed, type Bookmark, type Originals } from '../domain/outline';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readOutline } from '../infrastructure/readOutline';
////////////////////////////////////////////////////////////////////////////////////////??

interface BookmarksView {
  /** What came with each file that is open, as far as it was read. */
  originals: Originals;
  /** Whether the list is shown. Until somebody says, it is when there are any. */
  isOpen: boolean | null;
  /** Folded or not, where somebody changed what the document says. */
  folded: Readonly<Record<string, boolean>>;
  chosen: string | null;
  /** The one whose name is being typed. One that was just added gets its name in the same step. */
  naming: { id: string; isNew: boolean } | null;
}

/** How the bookmarks are shown. What they are is in the document. */
export const useBookmarksView = create<BookmarksView>()(() => ({ originals: {}, isOpen: null, folded: {}, chosen: null, naming: null }));

export const forgetBookmarks = (): void => useBookmarksView.setState(useBookmarksView.getInitialState(), true);

/** Reads the bookmarks of every file that is open and was not read yet. */
export const readBookmarks = async (): Promise<void> => {
  const known = useBookmarksView.getState().originals;
  await Promise.all(
    Object.values(openDocument.get().sources)
      .filter(({ id }) => !known[id])
      .map(async ({ id, pdfjs }) => {
        const { bookmarks } = await readOutline(pdfjs);
        // Another document may have been opened meanwhile.
        if (openDocument.get().sources[id]?.pdfjs === pdfjs) useBookmarksView.setState(({ originals }) => ({ originals: { ...originals, [id]: bookmarks } }));
      }),
  );
};

export const useBookmarks = (): Bookmark[] => {
  const outline = useDocument(s => s.parts.outline);
  const pages = useDocument(s => s.pages);
  const originals = useBookmarksView(s => s.originals);
  return useMemo(() => bookmarksOf(outline, originals, pages), [outline, originals, pages]);
};

export const bookmarksNow = (): Bookmark[] => {
  const { parts, pages } = openDocument.get();
  return bookmarksOf(parts.outline, useBookmarksView.getState().originals, pages);
};

/** Keeps the bookmarks as they are shown, with this change, and from then on goes by that. */
const change = (update: (bookmarks: Bookmark[]) => Bookmark[], { isLive = false } = {}): void => {
  const { parts, pages, setNow, setParts } = openDocument.get();
  const { originals } = useBookmarksView.getState();
  const docIds = pages.flatMap(({ source }) => (source.kind === 'pdf' && originals[source.docId] ? [source.docId] : []));
  const outline = { bookmarks: update(bookmarksNow()), taken: [...new Set([...(parts.outline?.taken ?? []), ...docIds])] };
  if (isLive) setNow(s => ({ ...s, parts: { ...s.parts, outline } }));
  else setParts({ outline });
};

export const MOVES = {
  up: (id: string) => change(list => moved(list, id, -1)),
  down: (id: string) => change(list => moved(list, id, 1)),
  in: (id: string) => change(list => movedIn(list, id)),
  out: (id: string) => change(list => movedOut(list, id)),
};

export const removeBookmark = (id: string): void => {
  change(list => removed(list, id));
  useBookmarksView.setState({ chosen: null });
};

export const nameBookmark = (id: string): void => useBookmarksView.setState({ chosen: id, naming: { id, isNew: false } });

const asTyped = (title?: string): string | undefined => title?.replace(/\s+/g, ' ').trim();

const titleOf = (list: readonly Bookmark[], id: string): string | undefined => {
  for (const one of list) {
    const title = one.id === id ? one.title : titleOf(one.children, id);
    if (title !== undefined) return title;
  }
  return undefined;
};

/**
 * Ends the typing of a name. An empty one, or none, leaves it as it was. So does the one it has: with a name that somebody
 * gave it a bookmark is theirs, and is written into a redacted file, where one of the document's own is not.
 */
export const finishNaming = (title?: string): void => {
  const { naming } = useBookmarksView.getState();
  useBookmarksView.setState({ naming: null });
  const typed = asTyped(title);
  if (naming && typed && typed !== asTyped(titleOf(bookmarksNow(), naming.id))) change(list => renamed(list, naming.id, typed), { isLive: naming.isNew });
};

/** Adds one for the page that somebody is looking at, and asks for its name. */
export const addBookmark = async (): Promise<void> => {
  await readBookmarks();
  const seen = pageInView();
  if (!seen) return;
  const { pages } = openDocument.get();
  const { id: pageId } = seen.page;
  const id = sid('bookmark');
  change(list => added(list, { id, title: `Page ${pages.findIndex(page => page.id === pageId) + 1}`, pageId, own: true, children: [] }, pages));
  editor.get().openPanel('pages');
  useBookmarksView.setState({ isOpen: true, chosen: id, naming: { id, isNew: true } });
};

export const showBookmarks = (): void => {
  editor.get().openPanel('pages');
  useBookmarksView.setState({ isOpen: true });
};

/** How far down a page as it is shown now this place is. */
const depthOf = async (page: Page, [left, top]: NonNullable<Bookmark['at']>): Promise<number | undefined> => {
  if (page.source.kind !== 'pdf' || top === null) return undefined;
  const pdfPage = await openDocument.get().sources[page.source.docId].pdfjs.getPage(page.source.pageIndex + 1);
  const view = pdfPage.getViewport({ scale: 1, rotation: totalRotation(page) });
  const [, y] = view.convertToViewportPoint(left ?? pdfPage.view[0], top) as [number, number];
  return y;
};

/** Brings the place that it leads to into view. */
export const goToBookmark = async ({ id, pageId, at }: Bookmark): Promise<void> => {
  useBookmarksView.setState({ chosen: id });
  const page = openDocument.get().pages.find(other => other.id === pageId);
  if (page) editor.get().showPage(page.id, at && (await depthOf(page, at).catch(() => undefined)));
};
