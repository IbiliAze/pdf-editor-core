////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { fileOf, installEngine, openBytes } from '../../../test/engine';
import { freshEditor } from '../../../test/editor';
import { bookmark, bookmarksIn, outlineObjects, wordsOf, type Entry } from '../../../test/outlines';
import { contains, element, exportStateFor } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import type { ExportOptions } from '../../workspace';
import { deletePages, duplicatePages, insertBlank, movePages, rotatePages } from '../../pages/application/pageActions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { bookmarksOf, renamed, type Bookmark } from '../domain/outline';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readOutline, readOutlines } from './readOutline';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** Pages that say `A1`, `A2` and so on. */
const book = async (letter: string, count: number, entries: readonly Entry[], rotate = 0): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 1; n <= count; n += 1) {
    const page = doc.addPage([400, 300]);
    page.setRotation(degrees(rotate));
    page.drawText(`${letter}${n}`, { x: 50, y: 250, size: 14, font });
  }
  if (entries.length) bookmark(doc, entries);
  return doc;
};

const ENTRIES: Entry[] = [
  {
    title: 'First part',
    to: 0,
    children: [
      { title: 'By a name', to: 1, by: 'name', at: ['XYZ', 72, 200, null] },
      { title: 'By its page', to: 2, at: ['FitH', 150], children: [{ title: 'Deep', to: 3, by: 'action', at: ['FitR', 10, 20, 90, 120] }] },
    ],
  },
  { title: 'Heading', children: [{ title: 'Übersicht – 目次', to: 4, at: ['FitV', 33] }] },
  { title: 'Web', more: { A: { S: 'URI', URI: PDFString.of('https://example.com/a?b=c') } } },
];

const open = async (doc: PDFDocument): Promise<Uint8Array> => {
  const bytes = await doc.save({ useObjectStreams: false });
  await openBytes(bytes);
  return bytes;
};
const pages = (): Page[] => openDocument.get().pages;
const ids = (...places: number[]) => places.map(place => pages()[place].id);
const build = (options?: ExportOptions) => buildPdf(exportStateOf(), options);
/** The bookmarks as the editor shows them now. */
const shown = async (): Promise<Bookmark[]> => {
  const { parts, sources, pages: all } = openDocument.get();
  return bookmarksOf(parts.outline, await readOutlines(sources), all);
};
/** Changes one, as somebody does by giving it another name. */
const rename = async (title: string, to: string): Promise<void> => {
  const find = (list: Bookmark[]): Bookmark | undefined => list.map(b => (b.title === title ? b : find(b.children))).find(Boolean);
  const list = await shown();
  openDocument.get().setParts({ outline: { bookmarks: renamed(list, find(list)!.id, to), taken: Object.keys(openDocument.get().sources) } });
};
const reopened = (bytes: Uint8Array) => PDFDocument.load(bytes, { updateMetadata: false });

describe('the bookmarks of a file', () => {
  it('are read with their pages, however those are named, and with where on them they lead', async () => {
    await open(await book('A', 5, ENTRIES));
    const { bookmarks, isByNumber } = await readOutline(Object.values(openDocument.get().sources)[0].pdfjs);
    expect(isByNumber).toBe(false);
    expect(bookmarks).toEqual([
      {
        title: 'First part',
        pageIndex: 0,
        children: [
          { title: 'By a name', pageIndex: 1, at: [72, 200], children: [] },
          { title: 'By its page', pageIndex: 2, at: [null, 150], children: [{ title: 'Deep', pageIndex: 3, at: [10, 120], children: [] }] },
        ],
      },
      { title: 'Heading', pageIndex: null, children: [{ title: 'Übersicht – 目次', pageIndex: 4, at: [33, null], children: [] }] },
      { title: 'Web', pageIndex: null, url: 'https://example.com/a?b=c', children: [] },
    ]);
  });

  it('are read by the names that older files keep', async () => {
    await open(await book('A', 2, [{ title: 'By an old name', to: 1, by: 'oldName', at: ['XYZ', 5, 6, 0] }]));
    const { bookmarks } = await readOutline(Object.values(openDocument.get().sources)[0].pdfjs);
    expect(bookmarks).toEqual([{ title: 'By an old name', pageIndex: 1, at: [5, 6], children: [] }]);
  });

  it('are read with how they look, and one that leads nowhere is a heading', async () => {
    await open(
      await book('A', 1, [
        { title: 'Red', to: 0, more: { C: [1, 0, 0], F: 3 } },
        { title: 'Folded', to: 0, children: [{ title: 'In it', to: 0 }], more: { Count: -1 } },
        { title: 'Nowhere', more: { Dest: PDFString.of('no such name') } },
        { title: 'Past the end', to: 7, by: 'number' },
      ]),
    );
    const { bookmarks, isByNumber } = await readOutline(Object.values(openDocument.get().sources)[0].pdfjs);
    expect(isByNumber).toBe(true);
    expect(bookmarks.map(({ children: _children, ...rest }) => rest)).toEqual([
      { title: 'Red', pageIndex: 0, bold: true, italic: true, color: [1, 0, 0] },
      { title: 'Folded', pageIndex: 0, closed: true },
      { title: 'Nowhere', pageIndex: null },
      { title: 'Past the end', pageIndex: null },
    ]);
  });

  it('are none in a file without any, in one that is closed, and where nothing can be read', async () => {
    await open(await book('A', 1, []));
    const { pdfjs } = Object.values(openDocument.get().sources)[0];
    expect(await readOutline(pdfjs)).toEqual({ bookmarks: [], isByNumber: false });
    expect(await readOutline(null)).toEqual({ bookmarks: [], isByNumber: false });
    expect(await readOutline({ getOutline: () => Promise.reject(new Error('closed')) } as never)).toEqual({ bookmarks: [], isByNumber: false });
  });
});

const AS_THEY_CAME = 'First part > A1 (By a name > A2, By its page > A3 (Deep > A4)), Heading > - (Übersicht – 目次 > A5), Web > -';

describe('the bookmarks of a download', () => {
  it('are the file’s own objects while nobody changed them, also when pages are moved', async () => {
    const before = await open(await book('A', 5, ENTRIES));
    const raw = outlineObjects(await reopened(before)).map(String);
    expect(outlineObjects(await reopened(await build())).map(String)).toEqual(raw);
    movePages(ids(4), 0);
    const after = await build();
    expect(outlineObjects(await reopened(after)).map(String)).toEqual(raw);
    expect(await bookmarksIn(after)).toBe(AS_THEY_CAME);
  });

  it('follow their pages also where the file led to them by number', async () => {
    await open(await book('A', 3, [{ title: 'To A2', to: 1, by: 'number' }]));
    movePages(ids(1), 3);
    expect(await bookmarksIn(await build())).toBe('To A2 > A2');
  });

  it('lead to the right pages after some were moved, turned, added and taken out', async () => {
    await open(await book('A', 5, ENTRIES));
    movePages(ids(4), 0);
    insertBlank(pages()[0].id, 'same');
    rotatePages(ids(3), 90);
    deletePages([pages().find(({ source }) => source.kind === 'pdf' && source.pageIndex === 0)!.id]);
    expect(await bookmarksIn(await build())).toBe('By a name > A2, By its page > A3 (Deep > A4), Heading > - (Übersicht – 目次 > A5), Web > -');
  });

  it('are written with the place on the page, how they look and what is folded', async () => {
    await open(
      await book('A', 2, [
        {
          title: 'Styled',
          to: 1,
          at: ['XYZ', 72, 200, 2],
          more: { C: [1, 0, 0], F: 2, Count: -2 },
          children: [{ title: 'x', to: 0, children: [{ title: 'y', to: 0 }] }],
        },
        { title: 'Slanted', to: 0, at: ['FitH', 120], more: { F: 1 } },
        { title: 'Web', more: { A: { S: 'URI', URI: PDFString.of('https://example.com/(a)') } } },
      ]),
    );
    await rename('Slanted', 'Named here');
    const doc = await reopened(await build());
    const [styled, x, y, slanted, web] = outlineObjects(doc);
    const part = (item: typeof styled, key: string) => wordsOf(item.lookup(PDFName.of(key)));
    const [first, second] = doc.getPages().map(({ ref }) => String(ref));
    expect([part(styled, 'Dest'), part(styled, 'C'), part(styled, 'F'), part(styled, 'Count')]).toEqual([`${second} /XYZ 72 200 null`, '1 0 0', '2', '-2']);
    expect([part(x, 'Count'), part(y, 'Count')]).toEqual(['1', 'undefined']);
    // The whole page was shown there, so it is the corner.
    expect(part(y, 'Dest')).toBe(`${first} /XYZ 0 300 null`);
    expect([part(slanted, 'Dest'), part(slanted, 'F')]).toEqual([`${first} /XYZ null 120 null`, '1']);
    expect(String(web.lookup(PDFName.of('A')))).toContain('/URI');
    expect(web.has(PDFName.of('Dest'))).toBe(false);
    const read = await readOutline(Object.values(openDocument.get().sources)[0].pdfjs);
    await openBytes(await build());
    const again = await readOutline(Object.values(openDocument.get().sources)[0].pdfjs);
    expect(again.bookmarks[2].url).toBe(read.bookmarks[2].url);
    expect(String(doc.catalog.lookup(PDFName.of('Outlines')))).toContain('/Count 3');
  });

  it('lead to the corner of what is seen of a page that was cropped, turned or not', async () => {
    await open(await book('A', 1, [{ title: 'One', to: 0 }], 90));
    openDocument.get().commit(s => ({ ...s, pages: s.pages.map(page => ({ ...page, crop: { x: 20, y: 30, w: 100, h: 100 } })) }));
    await rename('One', 'Mine');
    const doc = await reopened(await build());
    // The page lies on its side: its left edge is on top, and what is seen at the left was at the bottom.
    expect(wordsOf(outlineObjects(doc)[0].lookup(PDFName.of('Dest')))).toBe(`${doc.getPage(0).ref} /XYZ 30 20 null`);
  });

  it('leave nothing of the ones that were changed or taken out', async () => {
    await open(
      await book('A', 2, [
        { title: 'OLDNAME', to: 0 },
        { title: 'GONENAME', to: 1 },
      ]),
    );
    expect(contains(await build(), 'OLDNAME')).toBe(true);
    const list = renamed((await shown()).slice(0, 1), (await shown())[0].id, 'NEWNAME');
    const taken = Object.keys(openDocument.get().sources);
    openDocument.get().setParts({ outline: { bookmarks: list, taken } });
    const changed = await build();
    expect([contains(changed, 'OLDNAME'), contains(changed, 'GONENAME'), contains(changed, 'NEWNAME')]).toEqual([false, false, true]);
    expect(await bookmarksIn(changed)).toBe('NEWNAME > A1');
    openDocument.get().setParts({ outline: { bookmarks: [], taken } });
    const none = await build();
    expect(contains(none, 'NEWNAME')).toBe(false);
    expect((await reopened(none)).catalog.has(PDFName.of('Outlines'))).toBe(false);
  });

  it('are of all files that were put together, and of the first of two copies of a page', async () => {
    await open(await book('A', 2, [{ title: 'About A', to: 1, by: 'name' }]));
    await openDocument.get().addSource(fileOf(await (await book('B', 2, [{ title: 'About B', to: 1 }])).save()), pages()[0].id);
    duplicatePages(ids(2));
    expect(await bookmarksIn(await build())).toBe('About A > A2, About B > B2');
  });

  it('of some pages are those that lead to them, with nothing that is about the rest', async () => {
    await open(await book('A', 5, [...ENTRIES, { title: 'Nowhere' }]));
    const part = await build({ pageIds: ids(3, 1) });
    expect(await bookmarksIn(part)).toBe('By a name > A2, Deep > A4');
    for (const word of ['First part', 'Heading', 'Nowhere', 'example.com']) expect(contains(part, word), word).toBe(false);
  });

  it('are none when nothing leads to its pages', async () => {
    await open(await book('A', 2, [{ title: 'One', to: 0 }]));
    expect((await reopened(await build({ pageIds: ids(1) }))).catalog.has(PDFName.of('Outlines'))).toBe(false);
  });

  it('go into a file whose original cannot be read any more, as they were kept', async () => {
    const state = await exportStateFor(await book('A', 1, []), {
      parts: { outline: { bookmarks: [{ id: 'b', title: 'Kept', pageId: 'p1', own: true, children: [] }], taken: ['s'] } },
    });
    expect(await bookmarksIn(await buildPdf(state))).toBe('Kept > A1');
  });
});

describe('a file with a redaction', () => {
  const redact = (pageId: string) => element({ id: 1, type: 'redact', pageId, x: 40, y: 30, w: 80, h: 30 });

  it('has none of the bookmarks that came with the document, which may say what was under it', async () => {
    await open(
      await book('A', 3, [
        { title: 'Settled with SECRETWORD', to: 0, children: [{ title: 'Costs of SECRETWORD', to: 1 }] },
        { title: 'SECRETSITE', more: { A: { S: 'URI', URI: PDFString.of('https://example.com/SECRETPATH') } } },
        { title: 'Harmless', to: 2 },
      ]),
    );
    expect(contains(await build(), 'SECRETWORD')).toBe(true);
    await rename('Harmless', 'Mine');
    await rename('SECRETSITE', 'Site');
    openDocument.get().commit(s => ({ ...s, elements: [redact(s.pages[0].id)] }));
    const out = await build();
    for (const word of ['SECRETWORD', 'SECRETSITE', 'SECRETPATH', 'Harmless']) expect(contains(out, word), word).toBe(false);
    // What was typed here stays, and leads to its page.
    expect(await bookmarksIn(out)).toBe('Site > -, Mine > A3');
  });

  it('leads to the corner of a page that is a picture now', async () => {
    await open(await book('A', 1, [{ title: 'One', to: 0, at: ['XYZ', 99, 88, null] }], 90));
    await rename('One', 'Mine');
    openDocument.get().commit(s => ({ ...s, elements: [redact(s.pages[0].id)] }));
    const doc = await reopened(await build());
    expect(wordsOf(outlineObjects(doc)[0].lookup(PDFName.of('Dest')))).toBe(`${doc.getPage(0).ref} /XYZ 0 400 null`);
  });
});
