////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage, installEngine, openBytes, readBack } from '../../../test/engine';
import { at, dragOver, freshEditor } from '../../../test/editor';
import { contains, element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, totalRotation, type Page, type Point } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { rotatePages } from '../../pages/application/pageActions';
import { editor, kindOf } from '../../workspace';
import { pagePointerDown, pagePointerUp } from '../../workspace/application/pointer';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { finishMeasuring, setScale } from '../application/measuring';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { MEASURE_COLOR, type MeasureElement } from '../domain/measure';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** Two inches of paper along the page and one across, whatever the page counts in, from this place in the file. */
const FROM = { x: 120, y: 110 };
interface Kind {
  rotate?: number;
  turn?: number;
  box?: boolean;
  unit?: number;
}

const open = async ({ rotate = 0, turn = 0, box = false, unit = 1 }: Kind = {}): Promise<Page> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 320]);
  page.setRotation(degrees(rotate));
  if (box) page.setCropBox(30, 20, 340, 280);
  if (unit !== 1) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit));
  await openBytes(await doc.save());
  if (turn) rotatePages([openDocument.get().pages[0].id], turn);
  return openDocument.get().pages[0];
};

/** Where this many inches from there are, on the page as it is shown. */
const shownAt = async (page: Page, across: number, along: number, unit = 1): Promise<Point> => {
  const { pdfjs } = Object.values(openDocument.get().sources)[0];
  const view = (await pdfjs.getPage(1)).getViewport({ scale: 1, rotation: totalRotation(page) });
  const [x, y] = view.convertToViewportPoint(FROM.x + (across * 72) / unit, FROM.y + (along * 72) / unit) as [number, number];
  return { x, y };
};

const measured = (): MeasureElement => openDocument.get().elements.at(-1) as MeasureElement;
const build = () => buildPdf(exportStateOf());
const press = (page: Page, point: Point) => {
  pagePointerDown(at(point) as never, page, null);
  pagePointerUp(at(point) as never, page, null);
};
/** What the screen says of it. */
const said = (): string | undefined => kindOf(measured())?.words?.(measured(), exportStateOf())[0]?.text;

const KINDS: Kind[] = [
  ...[0, 90, 180, 270].flatMap(rotate => [0, 90, 180, 270].map(turn => ({ rotate, turn }))),
  { rotate: 90, turn: 90, box: true },
  { box: true },
  { unit: 1.5 },
  { rotate: 270, turn: 180, box: true, unit: 1.25 },
];

describe('a measurement', () => {
  it.each(KINDS)('is of the paper, on the screen and in the file: %o', async kind => {
    const page = await open(kind);
    editor.set({ tool: 'measure' });
    setScale({ paper: 1, paperUnit: 'in', real: 1, realUnit: 'in' });
    const [a, b] = [await shownAt(page, 0, 0, kind.unit), await shownAt(page, 0, 2, kind.unit)];
    dragOver(page, [a, b]);
    expect(said()).toBe('2.00 in');

    const file = await build();
    const [word, ...others] = await readBack(file);
    expect([word.text, others.length]).toEqual(['2.00 in', 0]);
    const { at: inkAt } = await drawnPage(file);
    // The line runs from the one place to the other, and no further.
    const along = (part: number): Point => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
    for (const part of [0.05, 0.3, 0.5, 0.95]) expect(inkAt(Math.floor(along(part).x), Math.floor(along(part).y)), `at ${part}`).not.toBe('#ffffff');
    for (const part of [-0.05, 1.05]) expect(inkAt(Math.round(along(part).x), Math.round(along(part).y)), `at ${part}`).toBe('#ffffff');
  });

  it('is as long at every zoom', async () => {
    const page = await open();
    setScale({ paper: 1, paperUnit: 'in', real: 1, realUnit: 'in' });
    const [a, b] = [await shownAt(page, 0, 0), await shownAt(page, 0, 2)];
    for (const zoom of [0.3, 1, 1.25, 3.7]) {
      editor.set({ tool: 'measure', zoom });
      dragOver(
        page,
        [a, b].map(({ x, y }) => ({ x: x * zoom, y: y * zoom })),
      );
      expect(said(), `at ${zoom}`).toBe('2.00 in');
    }
  });

  it('is an area within its corners, in the unit and by the scale that were set, also when they are set later', async () => {
    const page = await open({ rotate: 90 });
    editor.set({ tool: 'measure' });
    for (const [across, along] of [
      [0, 0],
      [1, 0],
      [1, 2],
      [0, 2],
    ])
      press(page, await shownAt(page, across, along));
    finishMeasuring();
    expect(said()).toBe('12.90 cm²');
    setScale({ paper: 1, paperUnit: 'in', real: 3, realUnit: 'm' });
    expect(said()).toBe('18.00 m²');
    const file = await build();
    expect((await readBack(file)).map(({ text }) => text).join('')).toBe('18.00 m²');
    const inside = await shownAt(page, 0.1, 0.1);
    const outside = await shownAt(page, -0.1, 0.1);
    const { at: inkAt } = await drawnPage(file);
    expect(inkAt(Math.round(inside.x), Math.round(inside.y))).toMatch(/^#[d-f]/);
    expect(inkAt(Math.round(outside.x), Math.round(outside.y))).toBe('#ffffff');
  });

  it('stands upright after the page was turned, and says the same', async () => {
    const page = await open();
    editor.set({ tool: 'measure' });
    dragOver(page, [await shownAt(page, 0, 0), await shownAt(page, 0, 2)]);
    expect(said()).toBe('5.08 cm');
    rotatePages([page.id], 90);
    expect(said()).toBe('5.08 cm');
    const file = await build();
    const doc = await pdfjsLib.getDocument({ data: file.slice() }).promise;
    const pdfPage = await doc.getPage(1);
    const [item] = (await pdfPage.getTextContent()).items as { transform: number[] }[];
    const [a, b] = pdfjsLib.Util.transform(pdfPage.getViewport({ scale: 1 }).transform, item.transform) as number[];
    expect([a > 0, Math.abs(b) < 0.001]).toEqual([true, true]);
    await doc.destroy();
  });

  it('is nowhere in the file when it was covered by a redaction', async () => {
    const page = await open();
    editor.set({ tool: 'measure' });
    const [a, b] = [await shownAt(page, 0, 0), await shownAt(page, 0, 2)];
    dragOver(page, [a, b]);
    setScale({ paper: 5.08, paperUnit: 'cm', real: 4711, realUnit: 'm' });
    expect(said()).toBe('4,711.00 m');
    openDocument.get().commit(s => ({
      ...s,
      elements: [...s.elements, element({ id: 99, type: 'redact', pageId: page.id, x: a.x - 20, y: b.y - 20, w: 120, h: a.y - b.y + 40 })],
    }));
    const file = await build();
    expect(contains(file, '4,711')).toBe(false);
    expect(await readBack(file)).toEqual([]);
    const { at: inkAt } = await drawnPage(file);
    expect(inkAt(Math.round(a.x), Math.round((a.y + b.y) / 2))).not.toBe(MEASURE_COLOR);
  });

  it.each([
    ['top', { x: 110, y: 58 }, { x: 290, y: 58 }],
    ['right', { x: 342, y: 80 }, { x: 342, y: 220 }],
    ['left', { x: 58, y: 80 }, { x: 58, y: 220 }],
  ])('has its number where the screen has it, on a cropped page that becomes a picture: a line near the %s edge', async (_edge, from, to) => {
    const page = await open();
    const crop = { x: 50, y: 50, w: 300, h: 200 };
    openDocument.set({ pages: [{ ...page, crop }] });
    editor.set({ tool: 'measure' });
    dragOver({ ...page, crop }, [from, to]);
    const [ground] = kindOf(measured())!.hides!(measured(), exportStateOf());
    expect([ground.y >= crop.y, ground.y + ground.h <= crop.y + crop.h]).toEqual([true, true]);
    const darkOn = async (file: Uint8Array): Promise<number> => {
      const { at: inkAt, width, height } = await drawnPage(file);
      expect([width, height]).toEqual([crop.w, crop.h]);
      let dark = 0;
      for (let down = 1; down < ground.h - 1; down += 1)
        for (let across = 1; across < ground.w - 1; across += 1)
          if (inkAt(Math.round(ground.x - crop.x + across), Math.round(ground.y - crop.y + down)) < '#8') dark += 1;
      return dark;
    };
    const drawn = await darkOn(await build());
    expect(drawn).toBeGreaterThan(30);

    const box = element({ id: 99, type: 'redact', pageId: page.id, x: 180, y: 140, w: 40, h: 20 });
    openDocument.get().commit(s => ({ ...s, elements: [...s.elements, box] }));
    const file = await build();
    expect(await readBack(file)).toEqual([]);
    const pictured = await darkOn(file);
    expect(pictured / drawn).toBeGreaterThan(0.6);
    expect(pictured / drawn).toBeLessThan(1.5);
  });

  it('hides what its number stands on, and nothing where its page is gone', async () => {
    const page = await open();
    editor.set({ tool: 'measure' });
    dragOver(page, [await shownAt(page, 0, 0), await shownAt(page, 0, 2)]);
    const [ground] = kindOf(measured())!.hides!(measured(), exportStateOf());
    const [word] = kindOf(measured())!.words!(measured(), exportStateOf());
    expect(ground.x).toBeLessThan(word.x);
    expect(ground.x + ground.w).toBeGreaterThan(word.x + word.width);
    const elsewhere = { ...exportStateOf(), pages: [] };
    expect([kindOf(measured())!.hides!(measured(), elsewhere), kindOf(measured())!.words!(measured(), elsewhere)]).toEqual([[], []]);
  });
});
