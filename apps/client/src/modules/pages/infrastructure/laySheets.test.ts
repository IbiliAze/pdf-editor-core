////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, PDFNumber, PDFString, rgb, StandardFonts } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { drawnPage, installEngine, openBytes, readBack } from '../../../test/engine';
import { contains, element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, type Page } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { redactRect } from '../../redaction';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

const INK = '#dc2626';
const RED = rgb(220 / 255, 38 / 255, 38 / 255);
const TWO: ExportOptions = { sheets: { layout: 2, paper: 'A4', frames: false } };
const BOOKLET: ExportOptions = { sheets: { layout: 'booklet', paper: 'A4', frames: false } };

const pages = (): Page[] => openDocument.get().pages;
const build = (options: ExportOptions) => buildPdf(exportStateOf(), options);

interface Made {
  size?: [number, number];
  rotate?: number;
}
/** Pages that say which they are, near the top left of what a reader sees. */
const numbered = async (made: Made[], change?: (doc: PDFDocument) => void | Promise<void>): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [i, { size = [595, 842] as [number, number], rotate = 0 }] of made.entries()) {
    const page = doc.addPage(size);
    page.setRotation(degrees(rotate));
    const [w, h] = size;
    const [x, y] = { 0: [40, h - 60], 90: [60, 40], 180: [w - 40, 60], 270: [w - 60, h - 40] }[rotate]!;
    page.drawText(`Page ${i + 1}`, { x, y, size: 24, font, rotate: degrees(rotate) });
  }
  await change?.(doc);
  return doc.save({ updateFieldAppearances: false });
};
const plain = (count: number) => numbered(Array.from({ length: count }, () => ({})));

/** What is on each side of the sheets, from left to right and from top to bottom. */
const sides = async (bytes: Uint8Array): Promise<string[][]> => {
  const found = await readBack(bytes);
  const count = (await PDFDocument.load(bytes)).getPageCount();
  return Array.from({ length: count }, (_, i) =>
    found
      .filter(({ page }) => page === i + 1)
      .sort((a, b) => Math.round((b.y - a.y) / 20) || a.x - b.x)
      .map(({ text }) => text),
  );
};

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('pages per sheet', () => {
  it('are in their order, four to a side, on the paper that was chosen', async () => {
    await openBytes(await plain(5));
    const bytes = await build({ sheets: { layout: 4, paper: 'Letter', frames: false } });
    expect(await sides(bytes)).toEqual([['Page 1', 'Page 2', 'Page 3', 'Page 4'], ['Page 5']]);
    expect((await PDFDocument.load(bytes)).getPages().map(page => page.getSize())).toEqual(Array(2).fill({ width: 612, height: 792 }));
  });

  it('are laid out as they are here: moved, left out, turned and cropped', async () => {
    await openBytes(await plain(4));
    const [first, second, , fourth] = pages();
    openDocument.set({ pages: [fourth, { ...first, crop: { x: 20, y: 20, w: 200, h: 100 } }, second] });
    const bytes = await build({ ...TWO, pageIds: [fourth.id, first.id] });
    expect(await sides(bytes)).toEqual([['Page 4', 'Page 1']]);
    const [whole, cropped] = await readBack(bytes);
    // The cropped one is wider than it is high, and is made as wide as the cell.
    expect(cropped.size / whole.size).toBeGreaterThan(2);
  });

  it.each([0, 90, 180, 270])('stand upright, whatever their size and the turn in their file: %i', async rotate => {
    const sizes: Made[] = [{ size: [595, 842], rotate }, { size: [842, 595], rotate }, { size: [300, 300], rotate }, {}];
    await openBytes(await numbered(sizes));
    const bytes = await build({ sheets: { layout: 4, paper: 'A4', frames: false } });
    const { width, height } = (await PDFDocument.load(bytes)).getPage(0).getSize();
    const corner = (text: string) => {
      const found = all.find(word => word.text === text)!;
      return [found.x < width / 2 ? 'left' : 'right', found.y > height / 2 ? 'top' : 'bottom'].join(' ');
    };
    const all = await readBack(bytes);
    expect(['Page 1', 'Page 2', 'Page 3', 'Page 4'].map(corner)).toEqual(['left top', 'right top', 'left bottom', 'right bottom']);
    const { items } = await (await (await pdfjsLib.getDocument({ data: bytes.slice() }).promise).getPage(1)).getTextContent();
    for (const item of items) if ('str' in item && item.str.trim()) expect(Math.abs(item.transform[1])).toBeLessThan(0.001);
  });

  it('look as they do on their own: a page that is turned, has a crop box of its own and is counted in larger steps', async () => {
    await openBytes(
      await numbered([{ size: [400, 300], rotate: 90 }], doc => {
        const page = doc.getPage(0);
        page.setCropBox(50, 20, 300, 200);
        page.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
        page.drawRectangle({ x: 100, y: 60, width: 80, height: 40, color: RED });
        // Beside what is shown, and so not to be on the sheet either.
        page.drawRectangle({ x: 0, y: 0, width: 45, height: 300, color: RED });
      }),
    );
    const alone = await drawnPage(await build({}));
    expect([alone.width, alone.height]).toEqual([400, 600]);
    const sheet = await drawnPage(await build(TWO));
    // Of two that would fit, it is the left one: 6 mm from the edges, 4 mm from the other, as high as the paper lets it.
    const cell = { w: (842 - (12 + 4) * (72 / 25.4)) / 2, h: 595 - 12 * (72 / 25.4) };
    const scale = Math.min(cell.w / 400, cell.h / 600);
    const [left, top] = [17 + (cell.w - 400 * scale) / 2, 17 + (cell.h - 600 * scale) / 2];
    let inks = 0;
    for (let y = 6; y < 600; y += 12) {
      for (let x = 6; x < 400; x += 12) {
        const ink = alone.at(x, y) === INK;
        if (ink) inks += 1;
        expect(sheet.at(Math.round(left + x * scale), Math.round(top + y * scale)) === INK, `at ${x}, ${y}`).toBe(ink);
      }
    }
    expect(inks).toBeGreaterThan(20);
    let all = 0;
    for (let y = 2; y < 595; y += 6) for (let x = 2; x < 842; x += 6) if (sheet.at(x, y) === INK) all += 1;
    expect(all).toBeLessThan(((160 * 80 * scale * scale) / 36) * 1.3);
  });

  it('have a thin line around them when that was asked for, and a blank page has its place', async () => {
    editorWith([], blankPages(2, { width: 595, height: 842 }));
    const inkOf = async (frames: boolean) => {
      const { at, width, height } = await drawnPage(await build({ sheets: { layout: 2, paper: 'A4', frames } }));
      let dark = 0;
      for (let x = 0; x < width; x += 1) if (at(x, Math.round(height / 2)) !== '#ffffff') dark += 1;
      return dark;
    };
    expect(await inkOf(false)).toBe(0);
    expect(await inkOf(true)).toBeGreaterThanOrEqual(4);
  });

  it('are not laid out when nobody asked for it', async () => {
    await openBytes(await plain(2));
    expect((await PDFDocument.load(await build({}))).getPageCount()).toBe(2);
  });
});

describe('a booklet', () => {
  it.each([
    [3, [['Page 1'], ['Page 2', 'Page 3']]],
    [
      4,
      [
        ['Page 4', 'Page 1'],
        ['Page 2', 'Page 3'],
      ],
    ],
    [5, [['Page 1'], ['Page 2'], ['Page 3'], ['Page 4', 'Page 5']]],
    [
      8,
      [
        ['Page 8', 'Page 1'],
        ['Page 2', 'Page 7'],
        ['Page 6', 'Page 3'],
        ['Page 4', 'Page 5'],
      ],
    ],
    [
      13,
      [['Page 1'], ['Page 2'], ['Page 3'], ['Page 4', 'Page 13'], ['Page 12', 'Page 5'], ['Page 6', 'Page 11'], ['Page 10', 'Page 7'], ['Page 8', 'Page 9']],
    ],
  ])('of %i pages comes out of the printer in the order in which it is folded', async (count, expected) => {
    await openBytes(await plain(count));
    const bytes = await build(BOOKLET);
    expect(await sides(bytes)).toEqual(expected);
    // The first page is on the right of the first side, where the front of a booklet is.
    const found = await readBack(bytes);
    expect(found.find(({ text }) => text === 'Page 1')?.x).toBeGreaterThan(842 / 2);
    expect(found.find(({ text }) => text === 'Page 2')?.x).toBeLessThan(842 / 2);
  });

  it('keeps its password', async () => {
    await openBytes(await plain(5));
    const bytes = await build({ ...BOOKLET, password: { userPassword: 'correct horse' } });
    await expect(pdfjsLib.getDocument({ data: bytes.slice() }).promise).rejects.toThrow(/password/i);
    const open = await pdfjsLib.getDocument({ data: bytes.slice(), password: 'correct horse' }).promise;
    expect(open.numPages).toBe(4);
    const { items } = await (await open.getPage(4)).getTextContent();
    expect(items.flatMap(item => ('str' in item && item.str.trim() ? [item.str] : []))).toEqual(['Page 4', 'Page 5']);
  });
});

describe('what is on a page besides its own content', () => {
  const withForm = (doc: PDFDocument) => {
    const field = doc.getForm().createTextField('name');
    field.addToPage(doc.getPage(0), { x: 60, y: 300, width: 300, height: 30 });
  };

  it.each([true, false])('the answers of a form are drawn before the pages are laid out, whether or not they were to be locked: %s', async flattenForms => {
    await openBytes(await numbered([{}, {}], withForm));
    openDocument.get().setFormValue('name', 'Ann Example');
    const bytes = await build({ ...TWO, flattenForms });
    expect((await sides(bytes))[0]).toContain('Ann Example');
    const doc = await PDFDocument.load(bytes);
    expect(doc.catalog.has(PDFName.of('AcroForm'))).toBe(false);
    expect(doc.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
  });

  it('an answer that the file has without a picture of it is drawn as well', async () => {
    await openBytes(
      await numbered([{}, {}], doc => {
        withForm(doc);
        const field = doc.getForm().getTextField('name');
        field.setText('Was there before');
        field.acroField.getWidgets()[0].dict.delete(PDFName.of('AP'));
      }),
    );
    expect((await sides(await build(TWO)))[0]).toContain('Was there before');
  });

  it('a mark is cut off where the page is', async () => {
    await openBytes(
      await numbered([{}, {}], doc => {
        const { context } = doc;
        const look = context.register(context.flateStream('0.8627 0.149 0.149 rg 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10] }));
        const page = doc.getPage(0);
        page.setCropBox(100, 100, 300, 300);
        page.node.set(
          PDFName.of('Annots'),
          context.obj([context.register(context.obj({ Type: 'Annot', Subtype: 'Square', Rect: [350, 200, 595, 300], AP: { N: look } }))]),
        );
      }),
    );
    const { at, width } = await drawnPage(await build(TWO));
    const reds = Array.from({ length: width }, (_, x) => x).filter(x => at(x, 297) === INK);
    expect(reds.length).toBeGreaterThan(40);
    // Its page is the left one of two, and ends before the middle.
    expect(Math.max(...reds)).toBeLessThan(width / 2);
  });

  it('what others marked on it is there as it looks, and what only opens is not', async () => {
    await openBytes(
      await numbered([{ rotate: 90 }, {}], doc => {
        const { context } = doc;
        const look = (more: object) =>
          context.register(context.flateStream('0.8627 0.149 0.149 rg 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10], ...more }));
        const mark = (Subtype: string, Rect: number[], more: object = {}) =>
          context.register(context.obj({ Type: 'Annot', Subtype, Rect, AP: { N: look({}) }, Contents: PDFString.of(`what ${Subtype} says`), ...more }));
        const states = context.obj({ On: look({}), Off: look({}) });
        doc
          .getPage(0)
          .node.set(
            PDFName.of('Annots'),
            context.obj([
              mark('Square', [100, 100, 200, 160]),
              mark('Stamp', [300, 100, 400, 160], { AP: { N: states }, AS: 'On' }),
              mark('Text', [100, 400, 200, 460]),
              mark('Circle', [300, 400, 400, 460], { F: 2 }),
              mark('Ink', [100, 600, 100, 600]),
              mark('Line', [300, 600, 400, 660], { AP: { N: states } }),
              context.register(context.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: [10, 10, 50, 50] })),
            ]),
          );
      }),
    );
    const bytes = await build(TWO);
    const { at } = await drawnPage(bytes);
    const seen = { square: 0, others: 0 };
    // Turned by 90, the first page is 842 wide and lies in the left half, or in the upper one when the sheet is upright.
    const { width, height } = await drawnPage(bytes);
    for (let y = 1; y < height; y += 3) for (let x = 1; x < width; x += 3) if (at(x, y) === INK) seen.square += 1;
    const page = { w: 842, h: 595 };
    const cell = width > height ? { w: (width - 45.35) / 2, h: height - 34 } : { w: width - 34, h: (height - 45.35) / 2 };
    const scale = Math.min(cell.w / page.w, cell.h / page.h);
    // Two of 100 by 60 points, and none of the note, the hidden one, the one of no size and the one without a state.
    expect(seen.square / ((2 * 100 * 60 * scale * scale) / 9)).toBeCloseTo(1, 0);
    expect(everything(bytes)).not.toContain('what Square says');
  });
});

describe('the file', () => {
  it('has the words of the document about itself, the layers and what language it is in, and says where it was made', async () => {
    await openBytes(
      await numbered([{}, {}], doc => {
        doc.setTitle('The plan');
        doc.setLanguage('en-GB');
        const { context, catalog } = doc;
        const layer = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Draft lines') }));
        catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [layer], D: { OFF: [layer], Order: [layer] } }));
        const page = doc.getPage(0);
        page.node.Resources()!.set(PDFName.of('Properties'), context.obj({ L: layer }));
        const drawn = context.register(context.flateStream('/OC /L BDC 0.8627 0.149 0.149 rg 100 100 300 300 re f EMC'));
        page.node.addContentStream(drawn);
      }),
    );
    const bytes = await build(TWO);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.getTitle()).toBe('The plan');
    expect(doc.getProducer()).toMatch(/^Eight Mile PDF/);
    expect(String(doc.catalog.get(PDFName.of('Lang')))).toBe('(en-GB)');
    // What was hidden in the document is hidden on the sheet.
    const { at, width, height } = await drawnPage(bytes);
    for (let y = 1; y < height; y += 9) for (let x = 1; x < width; x += 9) expect(at(x, y)).not.toBe(INK);
  });

  it('has nothing of what was under a redaction, on the sheets or anywhere', async () => {
    const SECRET = 'MARKERWORD';
    await openBytes(
      await numbered([{}, {}], async doc => {
        const font = await doc.embedFont(StandardFonts.Helvetica);
        doc.getPage(0).drawText(SECRET, { x: 100, y: 500, size: 20, font });
        doc.getPage(1).drawText('Beside it', { x: 100, y: 500, size: 20, font });
      }),
    );
    const [first] = pages();
    openDocument.set({ elements: [redactRect(first.id, { x: 80, y: 842 - 530, w: 250, h: 50 })] });
    for (const options of [TWO, BOOKLET]) {
      const bytes = await build(options);
      expect(contains(bytes, SECRET)).toBe(false);
      expect((await sides(bytes)).flat()).toContain('Beside it');
      expect((await sides(bytes)).flat()).not.toContain('Page 1');
    }
  });

  it('says what to do when a page cannot be read', async () => {
    editorWith([element({ id: 1, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w: 20, h: 20, color: INK })], blankPages(1));
    const { laySheets } = await import('./laySheets');
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const broken = doc.context.register(doc.context.stream('garbage', { Filter: 'NoSuchFilter' }));
    page.node.set(PDFName.of('Contents'), broken);
    await expect(laySheets(await doc.save(), TWO)).rejects.toThrow(/could not be put on sheets.*one page per sheet/i);
  });
});
