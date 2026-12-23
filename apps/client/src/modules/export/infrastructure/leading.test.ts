////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef, PDFString, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate, annotationsIn, textIn } from '../../../test/comments';
import { blankPages, freshEditor } from '../../../test/editor';
import { contains, element, exportStateFor } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions, ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(freshEditor);

const name = PDFName.of;

/** Contents, and two chapters that lead back to them and on to one another. Each page has a comment of its own. */
const book = async (more?: (pages: PDFPage[]) => void) => {
  const doc = await PDFDocument.create();
  const pages = [doc.addPage([300, 200]), doc.addPage([300, 201]), doc.addPage([300, 202])];
  const [contents, first, second] = pages;
  const link = (from: PDFPage, to: PDFPage, more: Record<string, unknown> = { Dest: [to.ref, name('Fit')] }) => annotate(from, { Subtype: 'Link', ...more });
  link(contents, first);
  link(contents, second, { A: { Type: 'Action', S: 'GoTo', D: [second.ref, name('Fit')] } });
  link(contents, contents);
  link(first, contents);
  link(first, second);
  link(second, contents);
  for (const [i, page] of pages.entries()) annotate(page, { Subtype: 'Text', Contents: `COMMENT${i}` });
  more?.(pages);
  return doc;
};

const target = (link: PDFDict): PDFObject | undefined => {
  const action = link.lookup(name('A'));
  const to = action instanceof PDFDict ? action.lookup(name('D')) : link.lookup(name('Dest'));
  return to instanceof PDFArray ? to.get(0) : undefined;
};

/** For each page where its links lead, as places in the file, and how many pages there are among its objects, seen or not. */
const read = async (bytes: Uint8Array) => {
  const doc = await PDFDocument.load(bytes);
  const refs = doc.getPages().map(({ ref }) => ref.tag);
  const links = doc.getPages().map(({ node }) => (node.Annots()?.asArray() ?? []).map(object => doc.context.lookup(object, PDFDict)));
  return {
    heights: doc.getPages().map(page => page.getHeight()),
    links: links.map(all => all.filter(dict => textIn(dict, 'Subtype') === '/Link').map(dict => refs.indexOf(String(target(dict))))),
    pages: doc.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.lookup(name('Type')) === name('Page')).length,
  };
};

/** The same with an empty page after it, so that a new file is made and the book goes into it whole. */
const withAPage = (state: ExportState): ExportState => ({ ...state, pages: [...state.pages, { ...blankPages(1)[0], id: 'blank' }] });

describe('a link from one page to another', () => {
  it('leads to the page that is in a new file, which is there once', async () => {
    const bytes = await buildPdf(withAPage(await exportStateFor(await book())));
    expect(await read(bytes)).toEqual({ heights: [200, 201, 202, 300], links: [[1, 2, 0], [0, 2], [0], []], pages: 4 });
  });

  it('leads there also when the pages are in another order, or there twice', async () => {
    const asked = withAPage(await exportStateFor(await book()));
    const [contents, first, second, blank] = asked.pages;
    const turned = await buildPdf({ ...asked, pages: [second, blank, contents, first] });
    expect(await read(turned)).toEqual({ heights: [202, 300, 200, 201], links: [[2], [], [3, 0, 2], [2, 0]], pages: 4 });
    // The second of two leads to itself where the first does, and otherwise to the same pages.
    const twice = [contents, first, second, { ...contents, id: 'again' }];
    for (const pages of [twice, [...twice, blank]]) {
      const out = await read(await buildPdf({ ...asked, pages }));
      expect(out.links.slice(0, 4)).toEqual([[1, 2, 0], [0, 2], [0], [1, 2, 3]]);
      expect(out.pages).toBe(pages.length);
    }
  });

  it('brings nothing of a comment on another page along a second time', async () => {
    // A comment that is said to be an answer to one on another page.
    const doc = await book(([contents, first]) => {
      const [theirs] = first.node.Annots()!.asArray().slice(-1) as PDFRef[];
      annotate(contents, { Subtype: 'Text', Contents: 'ACROSS', IRT: theirs });
    });
    const asked = withAPage(await exportStateFor(doc));
    const [contents, first, second, blank] = asked.pages;
    for (const pages of [
      [contents, first, second, blank],
      [contents, first, second, { ...contents, id: 'again' }],
      [contents, first, second, { ...contents, id: 'again' }, blank],
    ]) {
      const out = await PDFDocument.load(await buildPdf({ ...asked, pages }));
      const said = out.context.enumerateIndirectObjects().flatMap(([, object]) => (object instanceof PDFDict ? [textIn(object, 'Contents')] : []));
      expect(said.filter(text => text === 'COMMENT1')).toHaveLength(1);
    }
  });

  it('may be to a page that is in no list of pages: that one is not brought along', async () => {
    const doc = await book(([contents]) => {
      const { context } = contents.doc;
      const hidden = context.register(
        context.obj({ Type: 'Page', MediaBox: [0, 0, 9, 9], Annots: [{ Subtype: 'Text', Contents: PDFString.of('NOWHERE') }] } as never),
      );
      annotate(contents, { Subtype: 'Link', Dest: [hidden, name('Fit')] });
    });
    const bytes = await buildPdf(withAPage(await exportStateFor(doc)));
    expect((await read(bytes)).pages).toBe(4);
    expect(contains(bytes, 'NOWHERE')).toBe(false);
  });

  it('goes through a long book without going too deep', async () => {
    const doc = await PDFDocument.create();
    const pages = Array.from({ length: 1500 }, () => doc.addPage([100, 100]));
    for (const [i, page] of pages.entries()) if (pages[i + 1]) annotate(page, { Subtype: 'Link', Dest: [pages[i + 1].ref, name('Fit')] });
    const { pages: count, links } = await read(await buildPdf(withAPage(await exportStateFor(doc))));
    expect(count).toBe(1501);
    expect(links.slice(-3)).toEqual([[1499], [], []]);
  }, 60_000);
});

describe('what is stuck on a page of a damaged file', () => {
  const damaged = async (annots: PDFObject | undefined): Promise<PDFDocument> => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    doc.addPage([300, 200]);
    if (annots) page.node.set(name('Annots'), annots);
    return doc;
  };
  const note = element({ id: 1, type: 'note', pageId: 'p1', x: 10, y: 10, text: 'Mine', color: '#fde047' });

  it.each([
    ['a number', PDFNumber.of(5)],
    ['a name', name('None')],
    ['nothing that is there', PDFRef.of(900)],
  ])('is nothing when the list of it is %s, and the file is written all the same', async (_what, annots) => {
    const asked = await exportStateFor(await damaged(annots), { elements: [note] });
    for (const [state, options] of [
      [asked, {}],
      [withAPage(asked), {}],
      [asked, { pageIds: ['p1'] }],
    ] satisfies [ExportState, ExportOptions][]) {
      const bytes = await buildPdf(state, options);
      expect((await annotationsIn(bytes)).map(dict => textIn(dict, 'Contents'))).toEqual(['Mine']);
    }
  });

  it('is written once when the list names it twice', async () => {
    const doc = await book(([contents]) => {
      const list = contents.node.Annots()!;
      list.push(list.get(list.size() - 1));
    });
    const bytes = await buildPdf(await exportStateFor(doc), { pageIds: ['p1'] });
    expect((await annotationsIn(bytes)).map(dict => textIn(dict, 'Contents'))).toEqual(['COMMENT0']);
  });
});
