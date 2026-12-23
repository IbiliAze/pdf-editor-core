////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFName, StandardFonts, type PDFPage, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate, annotationsIn, textIn, withPopup } from '../../../test/comments';
import { blankPages, freshEditor } from '../../../test/editor';
import { installEngine, readBack } from '../../../test/engine';
import { contains, element, exportStateFor, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { redactRect } from '../../redaction';
import type { ExportOptions, ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

// A file may name one list on several pages: of what is stuck on them, or of what they are drawn from. What is put on one
// of these pages is on that one alone.

beforeEach(() => {
  installEngine();
  freshEditor();
});

const [ANNOTS, CONTENTS] = [PDFName.of('Annots'), PDFName.of('Contents')];

/** Three pages, of which the first two have the same comments, or are drawn from the same. */
const sharing = async (key: PDFName, more?: (pages: PDFPage[], doc: PDFDocument) => void): Promise<PDFDocument> => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = [1, 2, 3].map(() => doc.addPage([300, 200]));
  for (const page of pages) page.drawText('PRINTED', { x: 20, y: 150, size: 12, font });
  const [first, second] = pages;
  for (const said of ['FIRSTWORD', 'SECONDWORD']) annotate(first, { Subtype: 'Text', Contents: said });
  more?.(pages, doc);
  await doc.flush();
  const list = doc.context.register(first.node.lookup(key)!);
  for (const page of [first, second]) page.node.set(key, list);
  return doc;
};

const comments = async (bytes: Uint8Array, page: number): Promise<(string | undefined)[]> =>
  (await annotationsIn(bytes, page)).filter(dict => textIn(dict, 'Subtype') === '/Text').map(dict => textIn(dict, 'Contents'));
const words = async (bytes: Uint8Array, page: number): Promise<string[]> =>
  (await readBack(bytes)).filter(piece => piece.page === page + 1).map(({ text }) => text);

/** What the editor calls the comment at this place of the list. */
const nameOf = (doc: PDFDocument, at: number): string => `${doc.getPage(0).node.Annots()!.get(at).toString().split(' ')[0]}R`;

const blank = { ...blankPages(1)[0], id: 'blank' };
/** The three ways that pages get into a file: with the original kept, copied into a new one, and cut loose from the rest before. */
const WAYS: [string, (state: ExportState) => ExportState, ExportOptions][] = [
  ['kept', state => state, {}],
  ['copied', state => ({ ...state, pages: [...state.pages, blank] }), {}],
  ['cut loose', state => state, { pageIds: ['p1', 'p2'] }],
  ['in another order', state => ({ ...state, pages: [state.pages[1], state.pages[0], state.pages[2]] }), {}],
];

it('brings nothing that was written on a redacted page to the one that shares its list', async () => {
  const box = redactRect('p1', { x: 10, y: 10, w: 100, h: 60 });
  const own = element({
    id: 2,
    type: 'text',
    pageId: 'p1',
    x: 30,
    y: 120,
    w: 200,
    h: 20,
    text: 'WRITTEN',
    size: 12,
    color: '#000000',
    font: 'Arimo',
    align: 'left',
  });
  const bytes = await buildPdf(await exportStateFor(await sharing(CONTENTS), { elements: [box, own] }));
  // It is not under the box, so it is written on the picture of its page.
  expect(await words(bytes, 0)).toEqual(['WRITTEN']);
  expect(await words(bytes, 1)).toEqual(['PRINTED']);
});

it('leaves a box of a form that is on both pages with its field, and the comments with their pages', async () => {
  const doc = await sharing(ANNOTS, ([page], own) => {
    const name = own.getForm().createTextField('name');
    name.addToPage(page, { x: 20, y: 80, width: 200, height: 20 });
    name.acroField.getWidgets()[0].dict.set(PDFName.of('IRT'), page.node.Annots()!.get(0));
  });
  const out = await PDFDocument.load(await buildPdf(await exportStateFor(doc)));
  const [box] = out.getForm().getTextField('name').acroField.getWidgets();
  for (const { node, ref } of out.getPages().slice(0, 2)) {
    const [one, other, field] = node
      .Annots()!
      .asArray()
      .map(object => out.context.lookup(object, PDFDict));
    expect(field).toBe(box.dict);
    for (const comment of [one, other]) expect(comment.get(PDFName.of('P'))).toBe(ref);
  }
  // Whatever it says of a comment is of the first page's, because it is one box on both.
  expect(box.dict.get(PDFName.of('IRT'))).toBe(out.getPage(0).node.Annots()!.get(0));
});

it('ties what two later pages have to the comment on each of them', async () => {
  const doc = await sharing(CONTENTS);
  const [one, two, three] = doc.getPages();
  const [asked] = one.node.Annots()!.asArray() as PDFRef[];
  two.node.addAnnot(asked);
  const reply = annotate(two, { Subtype: 'Text', Contents: 'REPLYWORD', IRT: asked, RT: 'R' });
  one.node.addAnnot(withPopup(two, reply));
  annotate(two, { Subtype: 'Popup', Parent: asked });
  for (const object of two.node.Annots()!.asArray() as PDFRef[]) three.node.addAnnot(object);
  const bytes = await buildPdf(await exportStateFor(doc));
  for (const page of [1, 2]) {
    const [comment, answer, window, other, ...rest] = await annotationsIn(bytes, page);
    expect(rest).toEqual([]);
    expect(answer.lookup(PDFName.of('IRT'))).toBe(comment);
    expect(answer.lookup(PDFName.of('Popup'))).toBe(window);
    expect(window.lookup(PDFName.of('Parent'))).toBe(answer);
    expect(other.lookup(PDFName.of('Parent'))).toBe(comment);
  }
  // One on the first page and two on each of the others: none is left over, with words that nobody could take off.
  const { context } = await PDFDocument.load(bytes);
  const windows = context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && textIn(object, 'Subtype') === '/Popup');
  expect(windows).toHaveLength(5);
});

it('keeps the window of a comment on the other page, also when the list of neither names it', async () => {
  const doc = await sharing(ANNOTS, ([page]) => {
    const [comment] = page.node.Annots()!.asArray() as PDFRef[];
    page.node.removeAnnot(withPopup(page, comment, { Contents: 'WINDOWWORD' }));
  });
  const bytes = await buildPdf(await exportStateFor(doc, { parts: { removedComments: { 's/0': [nameOf(doc, 0)] } } }));
  expect(await comments(bytes, 0)).toEqual(['SECONDWORD']);
  const [comment] = await annotationsIn(bytes, 1);
  expect(textIn(comment.lookup(PDFName.of('Popup'), PDFDict), 'Contents')).toBe('WINDOWWORD');
  expect(comment.lookup(PDFName.of('Popup'), PDFDict).lookup(PDFName.of('Parent'))).toBe(comment);
});

describe.each(WAYS)('pages that share a list, %s', (way, change, options) => {
  const [first, second] = way === 'in another order' ? [1, 0] : [0, 1];
  const build = async (doc: PDFDocument, extra: Partial<ExportState>) => buildPdf(change(await exportStateFor(doc, extra)), options);

  it('have a note where it was put, and not on the other', async () => {
    const note = element({ id: 1, type: 'note', pageId: 'p1', x: 30, y: 30, color: '#f2a922', text: 'MYNOTE' });
    const bytes = await build(await sharing(ANNOTS), { elements: [note] });
    expect(await comments(bytes, first)).toEqual(['FIRSTWORD', 'SECONDWORD', 'MYNOTE']);
    expect(await comments(bytes, second)).toEqual(['FIRSTWORD', 'SECONDWORD']);
  });

  it('have text where it was written, and not on the other', async () => {
    const text = element({
      id: 1,
      type: 'text',
      pageId: 'p2',
      x: 30,
      y: 60,
      w: 200,
      h: 20,
      text: 'WRITTEN',
      size: 12,
      color: '#000000',
      font: 'Arimo',
      align: 'left',
    });
    const bytes = await build(await sharing(CONTENTS), { elements: [text] });
    expect(await words(bytes, first)).toEqual(['PRINTED']);
    expect(await words(bytes, second)).toEqual(['PRINTED', 'WRITTEN']);
  });

  it('lose a comment where it was taken off, and not on the other', async () => {
    const doc = await sharing(ANNOTS);
    const called = nameOf(doc, 0);
    const taken = async (...pages: number[]) => build(doc, { parts: { removedComments: Object.fromEntries(pages.map(page => [`s/${page}`, [called]])) } });
    const one = await taken(0);
    expect(await comments(one, first)).toEqual(['SECONDWORD']);
    expect(await comments(one, second)).toEqual(['FIRSTWORD', 'SECONDWORD']);
    const other = await taken(1);
    expect(await comments(other, first)).toEqual(['FIRSTWORD', 'SECONDWORD']);
    expect(await comments(other, second)).toEqual(['SECONDWORD']);
    const both = await taken(0, 1);
    for (const page of [first, second]) expect(await comments(both, page)).toEqual(['SECONDWORD']);
    expect(contains(both, 'FIRSTWORD')).toBe(false);
  });

  it('have other words in a comment where it was changed, and an answer where it was given', async () => {
    const doc = await sharing(ANNOTS, ([page]) => {
      const [, asked] = page.node.Annots()!.asArray() as PDFRef[];
      withPopup(page, asked);
      annotate(page, { Subtype: 'Text', Contents: 'REPLYWORD', IRT: asked, RT: 'R' });
    });
    const called = nameOf(doc, 1);
    const review = { 's/0': { texts: { [called]: { text: 'CHANGED', changed: 1 } } } };
    const bytes = await build(doc, { parts: { review } });
    expect(await comments(bytes, first)).toEqual(['FIRSTWORD', 'CHANGED', 'REPLYWORD']);
    expect(await comments(bytes, second)).toEqual(['FIRSTWORD', 'SECONDWORD', 'REPLYWORD']);
    // Each page has a whole of its own: the answer, what it answers, and the window of that.
    for (const page of [first, second]) {
      const all = await annotationsIn(bytes, page);
      const popup = all.find(dict => textIn(dict, 'Subtype') === '/Popup')!;
      const reply = all.find(dict => textIn(dict, 'Contents') === 'REPLYWORD')!;
      const asked = all[1];
      expect(reply.lookup(PDFName.of('IRT'))).toBe(asked);
      expect(asked.lookup(PDFName.of('Popup'))).toBe(popup);
      expect(popup.lookup(PDFName.of('Parent'))).toBe(asked);
    }
  });

  describe('of which only the later one has what was answered', () => {
    const [IRT, PARENT] = [PDFName.of('IRT'), PDFName.of('Parent')];
    /** The first two pages name one comment. Only the second has its answers and a window of it, and an answer to what is on the third. */
    const answered = async () => {
      const doc = await sharing(CONTENTS);
      const [one, two, three] = doc.getPages();
      const [asked] = one.node.Annots()!.asArray() as PDFRef[];
      two.node.addAnnot(asked);
      const reply = annotate(two, { Subtype: 'Text', Contents: 'REPLYWORD', IRT: asked, RT: 'R' });
      annotate(two, { Subtype: 'Text', Contents: 'NEXTWORD', IRT: reply, RT: 'R' });
      annotate(two, { Subtype: 'Popup', Contents: 'FIRSTWORD', Parent: asked });
      const elsewhere = annotate(three, { Subtype: 'Text', Contents: 'ELSEWHERE' });
      annotate(two, { Subtype: 'Text', Contents: 'FARWORD', IRT: elsewhere, RT: 'R' });
      return doc;
    };
    /** What is on the second page, by its words or as the window that it is. */
    const read = async (bytes: Uint8Array) => {
      const all = await annotationsIn(bytes, second);
      const saying = (said: string) => all.find(dict => textIn(dict, 'Subtype') === '/Text' && textIn(dict, 'Contents') === said);
      return { asked: all[0], saying, popup: all.find(dict => textIn(dict, 'Subtype') === '/Popup') };
    };

    it('tie it to the comment on their own page', async () => {
      const { asked, saying, popup } = await read(await build(await answered(), {}));
      expect(textIn(asked, 'Contents')).toBe('FIRSTWORD');
      expect(saying('REPLYWORD')?.lookup(IRT)).toBe(asked);
      expect(saying('NEXTWORD')?.lookup(IRT)).toBe(saying('REPLYWORD'));
      // A page that is cut loose has only the windows that its comments name, and nothing of a page that is left out.
      if (way === 'cut loose') return;
      expect(popup?.lookup(PARENT)).toBe(asked);
      expect(textIn(saying('FARWORD')!.lookup(IRT, PDFDict), 'Contents')).toBe('ELSEWHERE');
    });

    it('keep it as it was when the comment is taken off the other', async () => {
      const doc = await answered();
      const bytes = await build(doc, { parts: { removedComments: { 's/0': [nameOf(doc, 0)] } } });
      expect(await comments(bytes, first)).toEqual(['SECONDWORD']);
      expect(await comments(bytes, second)).toEqual(['FIRSTWORD', 'REPLYWORD', 'NEXTWORD', 'FARWORD']);
      const { asked, saying } = await read(bytes);
      expect(saying('REPLYWORD')?.lookup(IRT)).toBe(asked);
    });

    it('have the old words of a comment nowhere on the page where it was changed', async () => {
      const doc = await answered();
      const review = { 's/1': { texts: { [nameOf(doc, 0)]: { text: 'CHANGED', changed: 1 } } } };
      const bytes = await build(doc, { parts: { review } });
      expect(await comments(bytes, first)).toEqual(['FIRSTWORD', 'SECONDWORD']);
      expect((await annotationsIn(bytes, second)).map(dict => textIn(dict, 'Contents'))).not.toContain('FIRSTWORD');
      expect(await comments(bytes, second)).toEqual(['CHANGED', 'REPLYWORD', 'NEXTWORD', 'FARWORD']);
    });
  });

  it('have an answer each that is no object of its own, tied to the comment on its page', async () => {
    const doc = await sharing(ANNOTS, ([page]) => {
      const list = page.node.Annots()!;
      const reply = page.doc.context.lookup(annotate(page, { Subtype: 'Text', Contents: 'REPLYWORD', IRT: list.get(0), RT: 'R' }), PDFDict);
      list.set(list.size() - 1, reply);
    });
    const bytes = await build(doc, {});
    for (const page of [first, second]) {
      const all = await annotationsIn(bytes, page);
      expect(all.map(dict => textIn(dict, 'Contents'))).toEqual(['FIRSTWORD', 'SECONDWORD', 'REPLYWORD']);
      expect(all[2].lookup(PDFName.of('IRT'))).toBe(all[0]);
    }
  });

  it('have an answer in the field where it was given, and not on the other', async () => {
    const doc = await sharing(CONTENTS, (pages, own) => own.getForm().createTextField('name').addToPage(pages[0], { x: 20, y: 80, width: 200, height: 20 }));
    const field = formField({ name: 'name', rect: { x: 20, y: 100, w: 200, h: 20 } });
    const bytes = await build(doc, { formFields: { p1: [field] }, formValues: { name: 'ANSWERED' } });
    expect(contains(bytes, 'ANSWERED')).toBe(true);
    expect(await words(bytes, second)).toEqual(['PRINTED']);
  });
});
