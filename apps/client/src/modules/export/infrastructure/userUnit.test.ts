////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage, installEngine, readBack } from '../../../test/engine';
import { element, exportStateFor, formField, PIXEL } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rotatePages, type EditorElement } from '../../document';
import { installContexts, type ExportState } from '../../workspace';
import { CONTEXTS } from '../../all';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { buildPdf } from './buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

beforeAll(() => installContexts(CONTEXTS));
beforeEach(installEngine);

const UNIT = 2;
const INK = '#dc2626';
const FONT = { family: 'Arimo', bold: false, italic: false };

/** A page of 200 by 150 that is shown at twice that, as a plan is. */
const stateOf = async (elements: EditorElement[], extra: Partial<ExportState> = {}): Promise<ExportState> => {
  const doc = await PDFDocument.create();
  doc.addPage([200, 150]).node.set(PDFName.of('UserUnit'), PDFNumber.of(UNIT));
  const state = await exportStateFor(doc, { elements, ...extra });
  return { ...state, pages: state.pages.map(page => ({ ...page, width: 400, height: 300 })) };
};

const on = (value: object): EditorElement => element({ id: 1, pageId: 'p1', color: INK, ...value });
const box = { x: 100, y: 60, w: 80, h: 40 };

/** How many points in a row, from this one down, are of the ink. */
const thickness = ({ at }: Awaited<ReturnType<typeof drawnPage>>, x: number, y: number): number => {
  let n = 0;
  while (at(x, y + n) === INK) n += 1;
  return n;
};

describe('on a page that counts in larger steps than a point', () => {
  it('what is added is where it was put', async () => {
    const page = await drawnPage(await buildPdf(await stateOf([on({ type: 'whiteout', ...box })])));
    expect([page.width, page.height]).toEqual([400, 300]);
    expect([page.at(102, 62), page.at(177, 97)]).toEqual([INK, INK]);
    expect([page.at(96, 62), page.at(184, 97), page.at(177, 104), page.at(102, 56)]).toEqual(Array(4).fill('#ffffff'));
  });

  it('a line is as thick as it is on the screen', async () => {
    const line = on({ type: 'shape', shape: 'line', x: 100, y: 60, w: 80, h: 0, strokeWidth: 8, fill: null, opacity: 1 });
    expect(thickness(await drawnPage(await buildPdf(await stateOf([line]))), 140, 56)).toBe(8);
    const path = on({ type: 'path', points: [box, { x: 180, y: 60 }], width: 8 });
    expect(thickness(await drawnPage(await buildPdf(await stateOf([path]))), 140, 56)).toBe(8);
    const frame = on({ type: 'shape', shape: 'rect', ...box, strokeWidth: 8, fill: null, opacity: 1 });
    expect(thickness(await drawnPage(await buildPdf(await stateOf([frame]))), 140, 56)).toBe(8);
    const ellipse = on({ type: 'shape', shape: 'ellipse', ...box, strokeWidth: 8, fill: null, opacity: 1 });
    expect(thickness(await drawnPage(await buildPdf(await stateOf([ellipse]))), 140, 56)).toBe(8);
    const arrow = on({ type: 'shape', shape: 'arrow', x: 100, y: 60, w: 80, h: 0, strokeWidth: 8, fill: null, opacity: 1 });
    const { at } = await drawnPage(await buildPdf(await stateOf([arrow])));
    // Its head is as long as three strokes and a bit, so it ends well before the middle of the line.
    expect([at(162, 72), at(135, 72)]).toEqual([INK, '#ffffff']);
  });

  it('a picture is as large as it was made', async () => {
    const asset = { id: 'a', bytes: PIXEL.slice().buffer as ArrayBuffer, mime: 'image/png' as const, url: '', width: 1, height: 1 };
    const page = await drawnPage(await buildPdf(await stateOf([on({ type: 'image', ...box, assetId: 'a', kind: 'image' })], { assets: { a: asset } })));
    expect([page.at(102, 62), page.at(177, 97)]).not.toContain('#ffffff');
    expect([page.at(96, 62), page.at(184, 97)]).toEqual(['#ffffff', '#ffffff']);
  });

  it('words have their size and their place, also on a page that is turned', async () => {
    const text = on({ type: 'text', x: 100, y: 60, w: 200, text: 'Added', size: 20, font: FONT });
    const state = await stateOf([text]);
    const [plain] = await readBack(await buildPdf(state));
    expect(plain.size * UNIT).toBeCloseTo(20, 3);
    expect([plain.x * UNIT, 300 - plain.y * UNIT]).toEqual([expect.closeTo(100, 2), expect.closeTo(60 + 20 * 0.8, 2)]);
    const [turned] = await readBack(await buildPdf({ ...state, pages: rotatePages(state.pages, ['p1'], 90) }));
    // Turned to the right, what is 60 from the top is 60 from the file's left, and what is 100 from the left 100 from its foot.
    expect([turned.x * UNIT, turned.y * UNIT]).toEqual([expect.closeTo(60 + 20 * 0.8, 2), expect.closeTo(100, 2)]);
    expect(turned.size * UNIT).toBeCloseTo(20, 3);
  });

  it('a stamp, a watermark and a page number are where they are seen', async () => {
    const stamp = on({ type: 'stamp', x: 200, y: 150, text: 'PAID', size: 24, font: { ...FONT, bold: true } });
    const texts = await readBack(await buildPdf(await stateOf([stamp])));
    expect(texts[0].size * UNIT).toBeCloseTo(24, 3);
    expect(Math.abs(texts[0].x * UNIT - 200)).toBeLessThan(60);
    expect(Math.abs(300 - texts[0].y * UNIT - 150)).toBeLessThan(20);

    const watermark = { text: 'DRAFT', font: { ...FONT, bold: true }, size: 40, color: INK, opacity: 1, angle: 0, pages: 'all' } as never;
    const [mark] = await readBack(await buildPdf(await stateOf([], { decorations: { watermark } })));
    expect(mark.size * UNIT).toBeCloseTo(40, 3);
    expect(300 - mark.y * UNIT).toBeCloseTo(150 + 40 * 0.35, 2);

    const pageNumbers = { template: '{n}', position: 'bl', font: FONT, size: 10, color: INK, margin: 28, startAt: 1, pages: 'all' } as never;
    const [number] = await readBack(await buildPdf(await stateOf([], { decorations: { pageNumbers } })));
    expect([number.x * UNIT, 300 - number.y * UNIT]).toEqual([expect.closeTo(28, 2), expect.closeTo(300 - 28 - 12 + 8, 2)]);
  });

  it('a note and a link lie over what they were laid over', async () => {
    const bytes = await buildPdf(await stateOf([on({ type: 'link', ...box, target: { kind: 'url', url: 'https://example.com' } })]));
    const annotations = (await PDFDocument.load(bytes)).getPage(0).node.lookup(PDFName.of('Annots'), PDFArray);
    const rect = annotations.lookup(0, PDFDict).lookup(PDFName.of('Rect'), PDFArray);
    expect(rect.asRectangle()).toEqual({ x: 50, y: 100, width: 40, height: 20 });
  });

  it('an answer that is drawn into its field is in it', async () => {
    const field = formField({ rect: { x: 100, y: 60, w: 200, h: 20 } });
    const state = await stateOf([], { formFields: { p1: [field] }, formValues: { f: 'Answered' } });
    // A new file, because of the page that is added. In the file as it was, the form draws its answers itself.
    const pages = [...state.pages, { ...state.pages[0], id: 'p2', source: { kind: 'blank' as const } }];
    const [answer] = await readBack(await buildPdf({ ...state, pages }));
    expect(answer.x * UNIT).toBeCloseTo(102, 2);
    expect(answer.size * UNIT).toBeCloseTo(12, 2);
  });
});
