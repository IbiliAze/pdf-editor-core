////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRef, type PDFDocument, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { windowOf } from '../../document';
import type { ExportCtx, ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { aboutItsPages, bookmarksOf, ownOnly, type Bookmark, type Place } from '../domain/outline';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { isAnyByNumber, readOutlines } from './readOutline';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;
const OUTLINES = name('Outlines');

/**
 * Takes the bookmarks of the original out of the file: pdf-lib writes every object it has loaded, and the words of one
 * that was removed would still be in it. Each number is left with nothing in it, since strict readers refuse a table
 * with gaps.
 */
const clear = ({ context, catalog }: PDFDocument): void => {
  const waiting: (PDFObject | undefined)[] = [catalog.get(OUTLINES)];
  const seen = new Set<PDFObject>();
  while (waiting.length) {
    const next = waiting.pop();
    const item = context.lookup(next);
    if (!(item instanceof PDFDict) || seen.has(item)) continue;
    seen.add(item);
    waiting.push(item.get(name('First')), item.get(name('Next')));
    for (const part of [next, item.get(name('Title'))]) if (part instanceof PDFRef) context.assign(part, PDFNull);
  }
  catalog.delete(OUTLINES);
};

/** How many of them are seen when the list is first shown. */
const seenOf = (bookmarks: readonly Bookmark[]): number => bookmarks.reduce((sum, { closed, children }) => sum + 1 + (closed ? 0 : seenOf(children)), 0);

/** A web address as a string that needs no escaping. */
const written = (url: string): PDFHexString => PDFHexString.of(Array.from(new TextEncoder().encode(url), byte => byte.toString(16).padStart(2, '0')).join(''));

type PlaceOf = (bookmark: Bookmark) => PDFObject | undefined;

const itemOf = ({ context }: PDFDocument, bookmark: Bookmark, placeOf: PlaceOf): PDFDict => {
  const { title, url, color, bold, italic } = bookmark;
  const place = placeOf(bookmark);
  return context.obj({
    Title: PDFHexString.fromText(title),
    ...(place && { Dest: place }),
    ...(!place && url && { A: { Type: 'Action', S: 'URI', URI: written(url) } }),
    ...(color && { C: color }),
    ...((italic || bold) && { F: (italic ? 1 : 0) + (bold ? 2 : 0) }),
  });
};

/** Writes a list, and under each of it what is in it. Answers its first and its last. */
const writeList = (out: PDFDocument, list: readonly Bookmark[], parent: PDFRef, placeOf: PlaceOf): { First: PDFRef; Last: PDFRef } => {
  const refs = list.map(() => out.context.nextRef());
  for (const [i, bookmark] of list.entries()) {
    const { children, closed } = bookmark;
    const item = itemOf(out, bookmark, placeOf);
    const add = (parts: Record<string, PDFObject | undefined>) => {
      for (const [key, value] of Object.entries(parts)) if (value) item.set(name(key), value);
    };
    add({ Parent: parent, Prev: refs[i - 1], Next: refs[i + 1] });
    // One that is folded says so by counting what it hides under nought.
    const seen = seenOf(children);
    if (seen) add({ ...writeList(out, children, refs[i], placeOf), Count: PDFNumber.of(closed ? 0 - seen : seen) });
    out.context.assign(refs[i], item);
  }
  return { First: refs[0], Last: refs[refs.length - 1] };
};

const write = (out: PDFDocument, bookmarks: readonly Bookmark[], placeOf: PlaceOf): void => {
  const root = out.context.nextRef();
  out.context.assign(root, out.context.obj({ Type: 'Outlines', ...writeList(out, bookmarks, root, placeOf), Count: seenOf(bookmarks) }));
  out.catalog.set(OUTLINES, root);
};

/** The place itself where the page is still the one of the file it came in, and otherwise the corner of what is seen of it. */
const placeOn = ({ out, page, modelPage, toPdf }: ExportCtx, at: Place | undefined): PDFObject => {
  const { x, y } = windowOf(modelPage);
  const [left, top] = toPdf(x, y);
  return out.context.obj([page.ref, 'XYZ', at ? at[0] : left, at?.[1] ?? top, null]);
};

/**
 * Writes the bookmarks as they are in the editor, for the pages that are in the file. An original that nobody changed the
 * bookmarks of keeps its own, which follow their pages. In a file that has a picture for a page something was removed, and
 * what came with the document may name it: only what was typed here is written into that.
 */
export const writeOutline = async ({ out, state, strategy, pages, pictured }: ExportRun): Promise<void> => {
  const { outline } = state.parts;
  const order = pages.map(({ modelPage }) => modelPage);
  if (strategy === 'inplace' && !outline) {
    const isMoved = order.some(({ source }, i) => source.kind === 'pdf' && source.pageIndex !== i);
    if (!isMoved || !(await isAnyByNumber(state.sources))) return;
  }

  let bookmarks = bookmarksOf(outline, await readOutlines(state.sources), order);
  if (order.length < state.pages.length) bookmarks = aboutItsPages(bookmarks);
  if (pictured.size) bookmarks = ownOnly(bookmarks);

  clear(out);
  if (!bookmarks.length) return;
  const byId = new Map(pages.map(ctx => [ctx.modelPage.id, ctx]));
  write(out, bookmarks, ({ pageId, at }) => {
    const ctx = byId.get(pageId ?? '');
    return ctx && placeOn(ctx, pictured.has(ctx.modelPage.id) ? undefined : at);
  });
};
