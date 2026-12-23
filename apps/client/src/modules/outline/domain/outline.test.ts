////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  aboutItsPages,
  added,
  bookmarksOf,
  countOf,
  findBookmark,
  moved,
  movedIn,
  movedOut,
  movesFor,
  ownOnly,
  removed,
  renamed,
  type Bookmark,
  type Original,
} from './outline';
////////////////////////////////////////////////////////////////////////////////////////??

const page = (id: string, pageIndex: number, docId = 'a'): Page => ({
  id,
  source: { kind: 'pdf', docId, pageIndex },
  intrinsicRotation: 0,
  rotation: 0,
  width: 400,
  height: 300,
});
const PAGES = [page('p1', 0), page('p2', 1), page('p3', 2)];
const original = (title: string, pageIndex: number | null, children: Original[] = [], more: Partial<Original> = {}): Original => ({
  title,
  pageIndex,
  children,
  ...more,
});
const bookmark = (id: string, pageId: string | null, children: Bookmark[] = [], more: Partial<Bookmark> = {}): Bookmark => ({
  id,
  title: `The ${id}`,
  pageId,
  children,
  ...more,
});
/** A list as an outline is written by hand: `a>p1(b>p1, c>p2)`. */
const shape = (bookmarks: readonly Bookmark[]): string =>
  bookmarks.map(({ title, pageId, children }) => `${title.replace('The ', '')}>${pageId}${children.length ? `(${shape(children)})` : ''}`).join(', ');

const FILE = [original('One', 0, [original('One a', 0), original('One b', 1, [original('Deep', 2)])]), original('Two', 2)];

describe('the bookmarks of a document', () => {
  it('are those that came with it, at the pages as they are called here', () => {
    const found = bookmarksOf(undefined, { a: FILE }, PAGES);
    expect(shape(found)).toBe('One>p1(One a>p1, One b>p2(Deep>p3)), Two>p3');
    expect(countOf(found)).toBe(5);
    expect(new Set([found[0].id, found[1].id, found[0].children[0].id, found[0].children[1].children[0].id]).size).toBe(4);
  });

  it('follow their pages when those are moved, and leave out one that was taken out, with what is under it moved up', () => {
    expect(shape(bookmarksOf(undefined, { a: FILE }, [PAGES[2], PAGES[0]]))).toBe('One>p1(One a>p1, Deep>p3), Two>p3');
    expect(shape(bookmarksOf(undefined, { a: FILE }, [PAGES[1]]))).toBe('One b>p2');
  });

  it('lead to the first of a page that is there twice', () => {
    expect(shape(bookmarksOf(undefined, { a: [original('One', 0)] }, [page('copy', 0), ...PAGES]))).toBe('One>copy');
  });

  it('keep a heading that leads nowhere, until all that was under it is gone', () => {
    const file = [
      original('Part', null, [original('Two', 2)]),
      original('Alone', null),
      original('Gone', null, [original('One', 0)]),
      original('Site', null, [original('One', 0)], { url: 'https://example.com/' }),
    ];
    expect(shape(bookmarksOf(undefined, { a: file }, [PAGES[2]]))).toBe('Part>null(Two>p3), Alone>null, Site>null');
  });

  it('are put together when files are, in the order of their pages', () => {
    const originals = { a: [original('A', 0)], b: [original('B', 0)] };
    expect(shape(bookmarksOf(undefined, originals, [page('q1', 0, 'b'), ...PAGES]))).toBe('B>q1, A>p1');
  });

  it('are what was made of them once they were changed, and those of a file that is added later come after', () => {
    const outline = { bookmarks: [bookmark('x', 'p2'), bookmark('y', 'gone', [bookmark('z', 'p1')])], taken: ['a'] };
    expect(shape(bookmarksOf(outline, { a: FILE, b: [original('B', 0)] }, [...PAGES, page('q1', 0, 'b')]))).toBe('x>p2, z>p1, B>q1');
    expect(bookmarksOf({ bookmarks: [], taken: ['a'] }, { a: FILE }, PAGES)).toEqual([]);
  });

  it('are none for blank pages, and while a file is not read yet', () => {
    expect(bookmarksOf(undefined, {}, [...PAGES, { ...PAGES[0], id: 'blank', source: { kind: 'blank' } }])).toEqual([]);
  });
});

describe('what somebody typed here', () => {
  it('is told from what came with the document, wherever it stands', () => {
    const list = [
      bookmark('a', 'p1', [bookmark('b', 'p1', [bookmark('c', 'p2')], { own: true }), bookmark('d', 'p2')]),
      bookmark('e', 'p3', [], { own: true }),
    ];
    expect(shape(ownOnly(list))).toBe('b>p1, e>p3');
    const [link] = ownOnly([bookmark('site', null, [], { own: true, url: 'https://example.com/secret' })]);
    expect(link).not.toHaveProperty('url');
  });
});

describe('for a file with some of the pages', () => {
  it('leaves out what came with the document and leads to none of them', () => {
    const list = [
      bookmark('a', null, [bookmark('b', 'p1'), bookmark('c', null, [], { url: 'https://example.com/' })]),
      bookmark('d', null, [bookmark('e', null)]),
      bookmark('f', null, [], { own: true }),
    ];
    expect(shape(aboutItsPages(list))).toBe('a>null(b>p1), f>null');
  });
});

describe('a change', () => {
  const list = [
    bookmark('a', 'p1', [bookmark('b', 'p1'), bookmark('c', 'p2', [bookmark('d', 'p2')])], { closed: true }),
    bookmark('e', 'p3'),
    bookmark('f', 'p3'),
  ];

  it('gives one another name, which is somebody’s own then', () => {
    const next = renamed(list, 'd', 'New');
    expect(findBookmark(next, 'd')).toEqual({ id: 'd', title: 'New', pageId: 'p2', own: true, children: [] });
    expect(findBookmark(next, 'nobody')).toBeUndefined();
    // What was not changed is the same as before.
    expect(next[1]).toBe(list[1]);
    expect(next[0].children[0]).toBe(list[0].children[0]);
  });

  it('takes one out, and what was under it moves up', () => {
    expect(shape(removed(list, 'c'))).toBe('a>p1(b>p1, d>p2), e>p3, f>p3');
    expect(shape(removed(list, 'a'))).toBe('b>p1, c>p2(d>p2), e>p3, f>p3');
  });

  it('moves one among those beside it, and no further', () => {
    expect(shape(moved(list, 'c', -1))).toBe('a>p1(c>p2(d>p2), b>p1), e>p3, f>p3');
    expect(shape(moved(list, 'a', 1))).toBe('e>p3, a>p1(b>p1, c>p2(d>p2)), f>p3');
    expect(shape(moved(list, 'a', -1))).toBe(shape(list));
    expect(shape(moved(list, 'f', 1))).toBe(shape(list));
  });

  it('puts one under another, which is opened for it, and takes it out again', () => {
    const under = movedIn(list, 'e');
    expect(shape(under)).toBe('a>p1(b>p1, c>p2(d>p2), e>p3), f>p3');
    expect(under[0].closed).toBeUndefined();
    expect(shape(movedOut(under, 'e'))).toBe(shape(list));
    expect(shape(movedOut(list, 'd'))).toBe('a>p1(b>p1, c>p2, d>p2), e>p3, f>p3');
    expect(shape(movedIn(list, 'a'))).toBe(shape(list));
    expect(shape(movedOut(list, 'e'))).toBe(shape(list));
  });

  it('says which moves there are', () => {
    expect(movesFor(list, 'a')).toEqual({ up: false, down: true, in: false, out: false });
    expect(movesFor(list, 'c')).toEqual({ up: true, down: false, in: true, out: true });
    expect(movesFor(list, 'nobody')).toEqual({ up: false, down: false, in: false, out: false });
  });

  it('puts a new one where its page comes', () => {
    expect(shape(added(list, bookmark('new', 'p2'), PAGES))).toBe('a>p1(b>p1, c>p2(d>p2)), new>p2, e>p3, f>p3');
    expect(shape(added(list, bookmark('new', 'p3'), PAGES))).toBe(`${shape(list)}, new>p3`);
    expect(shape(added([bookmark('part', null), bookmark('b', 'p3')], bookmark('new', 'p1'), PAGES))).toBe('part>null, new>p1, b>p3');
  });
});
