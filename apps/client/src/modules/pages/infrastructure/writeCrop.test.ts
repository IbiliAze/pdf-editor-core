////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, PDFNumber, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage, fileOf, installEngine, openBytes, readBack, written } from '../../../test/engine';
import { freshEditor } from '../../../test/editor';
import { contains, element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page, type Rect } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { duplicatePages, insertBlank, rotatePages } from '../application/pageActions';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

const INK = '#dc2626';
const CROP: Rect = { x: 60, y: 40, w: 180, h: 120 };

const pages = (): Page[] => openDocument.get().pages;
const crop = (index: number, rect: Rect) =>
  openDocument.get().commit(s => ({ ...s, pages: s.pages.map((page, i) => (i === index ? { ...page, crop: rect } : page)) }));
/** Two marks in the colour of nothing else: one inside of what is kept, one in the corner that is cut off. */
const mark = (index: number, at: Rect) =>
  openDocument
    .get()
    .commit(s => ({ ...s, elements: [...s.elements, element({ id: at.x + 1, type: 'whiteout', pageId: s.pages[index].id, color: INK, ...at })] }));
const build = (options?: ExportOptions) => buildPdf(exportStateOf(), options);

/** What is seen of the file is what is seen of the whole page through the window. */
const expectWindow = async (cropped: Uint8Array, whole: Uint8Array, window: Rect, page = 1): Promise<void> => {
  const [seen, all] = [await drawnPage(cropped, page), await drawnPage(whole, page)];
  expect([seen.width, seen.height]).toEqual([window.w, window.h]);
  const inks: [number, number][] = [];
  for (let y = 3; y < window.h; y += 6) {
    for (let x = 3; x < window.w; x += 6) {
      expect(seen.at(x, y), `at ${x}, ${y}`).toBe(all.at(window.x + x, window.y + y));
      if (seen.at(x, y) === INK) inks.push([x, y]);
    }
  }
  expect(inks.length).toBeGreaterThan(2);
};

const LETTER = [
  { lines: [['Kept in the middle', 80, 200, 14] as [string, number, number, number], ['OUTSIDE', 300, 20, 14] as [string, number, number, number]] },
];

/** A page as others make them: turned, with a crop box of its own that does not begin at 0, or counted in larger steps. */
const made = async ({ rotate = 0, box = false, unit = 1 }: { rotate?: number; box?: boolean; unit?: number }): Promise<Uint8Array> => {
  const doc = await written(LETTER);
  const page = doc.getPage(0);
  page.setRotation(degrees(rotate));
  if (box) {
    page.setMediaBox(-30, -20, 460, 360);
    page.setCropBox(10, 15, 380, 280);
  }
  if (unit !== 1) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit));
  return doc.save();
};

describe('a page that was cropped', () => {
  const turns = [0, 90, 180, 270];
  const kinds = [
    ...turns.flatMap(rotate => turns.map(turn => ({ rotate, turn, box: false, unit: 1 }))),
    ...turns.map(turn => ({ rotate: 90, turn, box: true, unit: 1 })),
    { rotate: 0, turn: 0, box: true, unit: 1 },
    { rotate: 270, turn: 90, box: true, unit: 2 },
    { rotate: 0, turn: 0, box: false, unit: 1.5 },
  ];

  it.each(kinds)('shows the window and nothing else, turned by $rotate in the file and $turn here, own box $box, unit $unit', async ({ turn, ...kind }) => {
    await openBytes(await made(kind));
    rotatePages([pages()[0].id], turn);
    mark(0, { x: 80, y: 60, w: 40, h: 30 });
    const whole = await build();
    crop(0, CROP);
    await expectWindow(await build(), whole, CROP);
  });

  it('keeps its window over the same words when it is turned after it was cropped', async () => {
    await openBytes(await made({ box: true }));
    mark(0, { x: 80, y: 60, w: 40, h: 30 });
    crop(0, CROP);
    const upright = await drawnPage(await build());
    rotatePages([pages()[0].id], 90);
    const turned = await drawnPage(await build());
    expect([turned.width, turned.height]).toEqual([120, 180]);
    for (const [x, y] of [
      [25, 25],
      [55, 45],
      [5, 5],
      [100, 100],
    ])
      expect(turned.at(119 - y, x)).toBe(upright.at(x, y));
  });

  it('has the window in a new file too, beside pages without one', async () => {
    await openBytes(await made({ rotate: 90, box: true }));
    insertBlank(null, 'A4');
    mark(0, { x: 80, y: 60, w: 40, h: 30 });
    const whole = await build();
    crop(0, CROP);
    const bytes = await build();
    await expectWindow(bytes, whole, CROP);
    const { width, height } = await drawnPage(bytes, 2);
    expect([width, height]).toEqual([595, 842]);
  });

  it('is cropped by itself when there are two of it, and when it leaves alone', async () => {
    await openBytes(await made({}));
    mark(0, { x: 80, y: 60, w: 40, h: 30 });
    crop(0, CROP);
    duplicatePages([pages()[0].id]);
    crop(0, { x: 0, y: 0, w: 300, h: 200 });
    const both = await build();
    expect([await drawnPage(both, 1), await drawnPage(both, 2)]).toMatchObject([
      { width: 300, height: 200 },
      { width: 180, height: 120 },
    ]);
    expect(await drawnPage(await build({ pageIds: [pages()[1].id] }))).toMatchObject({ width: 180, height: 120 });
  });

  it('is cropped as before beside the pages of another file that is put after it, and those are whole', async () => {
    await openBytes(await made({}));
    crop(0, CROP);
    await openDocument.get().addSource(fileOf(await made({ box: true, rotate: 90 }), 'more.pdf'), pages()[0].id);
    const bytes = await build();
    expect([await drawnPage(bytes, 1), await drawnPage(bytes, 2)]).toMatchObject([
      { width: CROP.w, height: CROP.h },
      { width: 280, height: 380 },
    ]);
    // As the page of the other file is seen, and not as it is in its file.
    crop(1, { x: 20, y: 30, w: 100, h: 200 });
    expect(await drawnPage(await build(), 2)).toMatchObject({ width: 100, height: 200 });
  });

  it.each([0, 90])('has the answers of its form where they were, turned by %i', async turn => {
    const doc = await written(LETTER);
    const field = doc.getForm().createTextField('name');
    field.addToPage(doc.getPage(0), { x: 90, y: 160, width: 120, height: 24, backgroundColor: rgb(220 / 255, 38 / 255, 38 / 255) });
    await openBytes(await doc.save());
    rotatePages([pages()[0].id], turn);
    await openDocument.get().ensureAllPageText();
    openDocument.get().setFormValue('name', 'Ann Example');
    const [before] = Object.values(openDocument.get().formFields);
    const whole = await build();
    const window = turn ? { x: 120, y: 60, w: 120, h: 180 } : CROP;
    crop(0, window);
    expect(Object.values(openDocument.get().formFields)).toEqual([before]);
    await expectWindow(await build(), whole, window);
    await expectWindow(await build({ flattenForms: true }), whole, window);
  });

  it('still holds what is outside: cropping hides and does not remove', async () => {
    await openBytes(await made({}));
    crop(0, CROP);
    const doc = await PDFDocument.load(await build());
    // Whoever takes the box away has the whole page again. pdf.js reads no words outside of it, so it has to go first.
    doc.getPage(0).node.delete(PDFName.of('CropBox'));
    expect((await readBack(await doc.save())).map(({ text }) => text)).toContain('OUTSIDE');
  });

  it('is given no box when it was not cropped', async () => {
    await openBytes(await made({}));
    const page = (await PDFDocument.load(await build())).getPage(0);
    expect(page.node.get(PDFName.of('CropBox'))).toBeUndefined();
  });
});

describe('a page that was cropped and has a redaction', () => {
  const SECRET = 'MARKERWORD';

  it.each([0, 90])('leaves as a picture that is cropped, with nothing under the redaction, turned by %i', async turn => {
    const doc = await written([
      {
        lines: [
          [SECRET, 100, 200, 14],
          ['Kept', 100, 170, 14],
        ],
      },
    ]);
    doc.getPage(0).setCropBox(10, 15, 380, 280);
    await openBytes(await doc.save());
    const redaction = { x: 85, y: 75, w: 120, h: 25 };
    openDocument.get().commit(s => ({ ...s, elements: [element({ id: 1, type: 'redact', pageId: s.pages[0].id, ...redaction })] }));
    rotatePages([pages()[0].id], turn);
    const whole = await drawnPage(await build());
    const window = turn ? { x: 160, y: 60, w: 110, h: 180 } : { x: 60, y: 50, w: 180, h: 110 };
    crop(0, window);
    const bytes = await build();
    expect(contains(bytes, SECRET)).toBe(false);
    expect(await readBack(bytes)).toEqual([]);
    const seen = await drawnPage(bytes);
    expect([seen.width, seen.height]).toEqual([window.w, window.h]);
    // The box lies on the picture where it lay on the page, and the words beside it are still there.
    let dark = 0;
    let other = 0;
    for (let y = 2; y < window.h; y += 4) {
      for (let x = 2; x < window.w; x += 4) {
        const colour = seen.at(x, y);
        if (colour === '#000000') dark += 1;
        else if (colour !== '#ffffff') other += 1;
        expect(colour === '#000000', `at ${x}, ${y}`).toBe(whole.at(window.x + x, window.y + y) === '#000000');
      }
    }
    expect(dark).toBeGreaterThan(100);
    expect(other).toBeGreaterThan(3);
  });
});
