////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { installEngine, openBytes } from '../../../test/engine';
import { blankPages, editorWith } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rules } from '../domain/rules';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readRules } from './readRules';
////////////////////////////////////////////////////////////////////////////////////////??

const black = rgb(0, 0, 0);

beforeEach(() => {
  installEngine();
  editorWith();
});

const rulesOf = async (doc: PDFDocument, angle = 0): Promise<Rules> => {
  await openBytes(await doc.save());
  const { pages, sources } = openDocument.get();
  return readRules(pages[0], sources, angle);
};
/** To whole points, so that half the width of a line does not matter. */
const rounded = (lines: readonly object[]): object[] =>
  lines.map(line => Object.fromEntries(Object.entries(line).map(([name, value]) => [name, Math.round(value as number)])));

describe('the lines of a page', () => {
  it('are those that are drawn, those that are filled, and the edges of boxes, from the top', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawLine({ start: { x: 40, y: 200 }, end: { x: 240, y: 200 }, color: black });
    page.drawRectangle({ x: 40, y: 100, width: 1, height: 100, color: black });
    page.drawRectangle({ x: 300, y: 100, width: 50, height: 40, borderColor: black, borderWidth: 1 });
    const { across, down } = await rulesOf(doc);
    expect(rounded(across)).toEqual(
      expect.arrayContaining([
        { y: 100, from: 40, to: 240 },
        { y: 200, from: 300, to: 350 },
        { y: 160, from: 300, to: 350 },
      ]),
    );
    expect(rounded(down)).toEqual(
      expect.arrayContaining([
        { x: 41, from: 100, to: 200 },
        { x: 300, from: 160, to: 200 },
        { x: 350, from: 160, to: 200 },
      ]),
    );
    expect(across.length + down.length).toBe(6);
  });

  it('are none of a slope, a curve, a large area or something short', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawLine({ start: { x: 40, y: 200 }, end: { x: 240, y: 250 }, color: black });
    page.drawRectangle({ x: 40, y: 40, width: 100, height: 100, color: black });
    page.drawLine({ start: { x: 40, y: 20 }, end: { x: 45, y: 20 }, color: black });
    page.drawEllipse({ x: 300, y: 100, xScale: 40, yScale: 20, borderColor: black, borderWidth: 1 });
    expect(await rulesOf(doc)).toEqual({ across: [], down: [], dots: [] });
  });

  it('are where the page shows them when it is turned, and where words at an angle see them', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.setRotation(degrees(90));
    page.drawLine({ start: { x: 40, y: 200 }, end: { x: 240, y: 200 }, color: black });
    expect(rounded((await rulesOf(doc)).down)).toEqual([{ x: 200, from: 40, to: 240 }]);
    expect(rounded((await rulesOf(doc, 90)).across)).toEqual([{ y: -200, from: 40, to: 240 }]);
  });

  it('are found in a part that is drawn as one', async () => {
    const [inner, doc] = await Promise.all([PDFDocument.create(), PDFDocument.create()]);
    inner.addPage([100, 100]).drawLine({ start: { x: 10, y: 50 }, end: { x: 90, y: 50 }, color: black });
    const [part] = await doc.embedPdf(await inner.save());
    const page = doc.addPage([400, 300]);
    page.drawPage(part, { x: 100, y: 100, width: 200, height: 200 });
    page.drawLine({ start: { x: 40, y: 20 }, end: { x: 240, y: 20 }, color: black });
    expect(rounded((await rulesOf(doc)).across)).toEqual([
      { y: 100, from: 120, to: 280 },
      { y: 280, from: 40, to: 240 },
    ]);
  });

  it('are read from a plan that is drawn as one path of very many parts', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    const drawing = `${'40 20 m 45 20 l '.repeat(200_000)} 40 200 m 240 200 l S`;
    page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(drawing)));
    expect(rounded((await rulesOf(doc)).across)).toEqual([{ y: 100, from: 40, to: 240 }]);
  });

  it('are none of a blank page', async () => {
    expect(await readRules(blankPages(1)[0], {}, 0)).toEqual({ across: [], down: [], dots: [] });
  });
});

it('finds the dots of a list that are drawn, full and hollow', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawCircle({ x: 50, y: 200, size: 2, color: black });
  page.drawCircle({ x: 60, y: 180, size: 2, borderColor: black, borderWidth: 0.5 });
  page.drawCircle({ x: 60, y: 100, size: 20, color: black });
  expect(rounded((await rulesOf(doc)).dots)).toEqual([
    { x: 50, y: 100 },
    { x: 60, y: 120 },
  ]);
});
