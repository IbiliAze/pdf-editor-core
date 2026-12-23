////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFName, type PDFPage } from 'pdf-lib';
import 'pdfjs-dist/build/pdf.worker.mjs';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, type EditorElement } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

const note = (value: object = {}) => element({ id: 1, type: 'note', pageId: 'p1', x: 50, y: 40, text: 'Check żółw', color: '#fde047', ...value });
const link = (target: object, value: object = {}) => element({ id: 1, type: 'link', pageId: 'p1', x: 50, y: 40, w: 100, h: 20, target, ...value });

const annotationsOf = (page: PDFPage): PDFDict[] => {
  const all = page.node.Annots();
  return all ? all.asArray().map((_, i) => all.lookup(i, PDFDict)) : [];
};
const exported = async (...elements: EditorElement[]): Promise<{ doc: PDFDocument; found: PDFDict[] }> => {
  editorWith(elements, blankPages(2));
  const doc = await PDFDocument.load(await buildPdf(exportStateOf()));
  return { doc, found: annotationsOf(doc.getPage(0)) };
};
const said = (dict: PDFDict, key: string): string =>
  (dict.lookup(PDFName.of(key)) as unknown as { decodeText?: () => string }).decodeText?.() ?? String(dict.lookup(PDFName.of(key)));

describe('a note in the file', () => {
  it('is a comment that readers know, where it was put', async () => {
    const [found] = (await exported(note())).found;
    expect(said(found, 'Subtype')).toBe('Text');
    expect(said(found, 'Contents')).toBe('Check żółw');
    expect(said(found, 'T')).toBe('Eight Mile PDF');
    expect(said(found, 'Rect')).toBe('[ 50 240 70 260 ]');
    expect(said(found, 'M')).toMatch(/^D:\d{14}Z$/);
  });

  it('carries the name of whoever wrote it', async () => {
    const [found] = (await exported(note({ author: 'Ada', text: undefined }))).found;
    expect(said(found, 'T')).toBe('Ada');
    expect(said(found, 'Contents')).toBe('');
  });
});

describe('a link in the file', () => {
  it('leads to an address, with a border only when it was asked for', async () => {
    const [plain] = (await exported(link({ kind: 'url', url: ' eightmile.co.uk ' }))).found;
    expect(said(plain.lookup(PDFName.of('A'), PDFDict), 'URI')).toBe('https://eightmile.co.uk');
    expect(said(plain, 'Border')).toBe('[ 0 0 0 ]');
    const [framed] = (await exported(link({ kind: 'url', url: 'https://a.example' }, { border: true }))).found;
    expect(said(framed, 'Border')).toBe('[ 0 0 1 ]');
    expect(framed.has(PDFName.of('C'))).toBe(true);
  });

  it.each([
    ['https://example.com/a_(b', 'https://example.com/a_(b'],
    ['https://example.com/a)b\\', 'https://example.com/a)b\\'],
    ['https://example.com/ż', 'https://example.com/%C5%BC'],
  ])('leads to the same address whatever letters it has: %s', async (url, expected) => {
    editorWith([link({ kind: 'url', url })], blankPages(1));
    const bytes = await buildPdf(exportStateOf());
    const [found] = annotationsOf((await PDFDocument.load(bytes)).getPage(0));
    expect(said(found.lookup(PDFName.of('A'), PDFDict), 'URI')).toBe(expected);
    const read = await pdfjsLib.getDocument({ data: bytes }).promise;
    expect(await (await read.getPage(1)).getAnnotations()).toMatchObject([{ subtype: 'Link', url: expected.replace('\\', '/') }]);
    await read.destroy();
  });

  it('leads to another page of the same file', async () => {
    const { doc, found } = await exported(link({ kind: 'page', pageId: 'p2' }));
    expect(said(found[0], 'Dest')).toBe(`[ ${doc.getPage(1).ref} /Fit ]`);
  });

  it('is left out when it leads nowhere', async () => {
    expect((await exported(link({ kind: 'url', url: ' ' }))).found).toEqual([]);
    expect((await exported(link({ kind: 'page', pageId: 'gone' }))).found).toEqual([]);
  });
});
