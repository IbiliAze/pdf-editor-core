////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { drawnPage, installEngine, openBytes, readBack } from '../../../test/engine';
import { contains, element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type FontSpec, type Rotation } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { rotatePages } from '../../pages/application/pageActions';
import { addElement } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { STAMP_FONT } from '../domain/stamp';
////////////////////////////////////////////////////////////////////////////////////////??

const RED = '#ff0000';
const font = (family: FontSpec['family']): FontSpec => ({ ...STAMP_FONT, family });
/** Its words are the same from the left as from the right, so that only up and down tell how it stands. */
const stamp = (value: object = {}) =>
  element({ id: 1, type: 'stamp', pageId: 'p1', x: 110, y: 80, text: 'OTTO', date: '1 May 2026', size: 18, color: RED, font: STAMP_FONT, ...value });
/** Small ones, because every point of them is looked at. */
const SMALL = blankPages(1, { width: 220, height: 160 });
const exported = (): Promise<Uint8Array> => buildPdf(exportStateOf());

/** Where there is red on the first page as it is shown. */
const inkOn = async (bytes: Uint8Array) => {
  const { at, width, height } = await drawnPage(bytes);
  const isInk = (x: number, y: number): boolean => {
    const [r, g] = [at(x, y).slice(1, 3), at(x, y).slice(3, 5)].map(part => parseInt(part, 16));
    return r > 200 && g < 110;
  };
  const found: [x: number, y: number][] = [];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (isInk(x, y)) found.push([x, y]);
  const [xs, ys] = [found.map(([x]) => x), found.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 };
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  // The words are heavier than the date under them, so most of the ink is towards the top of the stamp.
  const [dx, dy] = [mean(xs) - middle.x, mean(ys) - middle.y];
  const facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'below' : 'above';
  return { middle, w: right - left, h: bottom - top, facing };
};

beforeEach(installEngine);

describe('a stamp in the file', () => {
  it.each([0, 90, 180, 270] as const)('stands upright round its middle on a page that was turned by %i before', async rotation => {
    editorWith([stamp()], [{ ...SMALL[0], rotation }]);
    const ink = await inkOn(await exported());
    expect(ink.middle.x).toBeCloseTo(110, -0.5);
    expect(ink.middle.y).toBeCloseTo(80, -0.5);
    expect(ink.w).toBeGreaterThan(ink.h * 1.3);
    expect(ink.facing).toBe('above');
  });

  it.each([
    [90, 'right'],
    [180, 'below'],
    [-90, 'left'],
  ])('turns with its page when that is turned by %i after', async (turnedBy, facing) => {
    editorWith([stamp({ x: 90, y: 60 })], SMALL);
    const before = await inkOn(await exported());
    rotatePages(['p1'], turnedBy);
    const [el] = openDocument.get().elements as unknown as { x: number; y: number; turn: Rotation }[];
    expect(el.turn).toBe((turnedBy + 360) % 360);
    const after = await inkOn(await exported());
    expect(after.facing).toBe(facing);
    expect(after.middle.x).toBeCloseTo(el.x, -0.5);
    expect(after.middle.y).toBeCloseTo(el.y, -0.5);
    const [w, h] = turnedBy % 180 ? [before.h, before.w] : [before.w, before.h];
    expect(Math.abs(after.w - w)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.h - h)).toBeLessThanOrEqual(2);
  });

  it.each([0, 90, 180, 270])('stands where it is on the screen when the crop box does not begin at 0, turned by %i', async rotate => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 400]);
    page.setCropBox(50, 90, 180, 200);
    page.setRotation(degrees(rotate));
    await openBytes(await doc.save());
    addElement(stamp({ pageId: openDocument.get().pages[0].id, x: 85, y: 70 }));
    const { middle, facing } = await inkOn(await exported());
    expect(middle.x).toBeCloseTo(85, -0.5);
    expect(middle.y).toBeCloseTo(70, -0.5);
    expect(facing).toBe('above');
  });

  it('is letters and a line and no picture, with its date under its words', async () => {
    editorWith([stamp()]);
    const bytes = await exported();
    expect(everything(bytes)).not.toContain('/Subtype /Image');
    const [words, date] = await readBack(bytes);
    expect([words.text, date.text]).toEqual(['OTTO', '1 May 2026']);
    expect(date.y).toBeLessThan(words.y);
    expect(date.size).toBeLessThan(words.size);
  });
});

describe('the letters of a stamp', () => {
  const namesIn = (bytes: Uint8Array): string[] => [...new Set([...everything(bytes).matchAll(/\/BaseFont \/([A-Za-z]+)-/g)].map(match => match[1]))].sort();

  it('are taken from Arimo where the chosen font has none, and stand after one another', async () => {
    editorWith([stamp({ text: 'Zoë Жанна ok', date: undefined, font: font('Lato') })]);
    const bytes = await exported();
    expect(namesIn(bytes)).toEqual(['Arimo', 'Lato']);
    const parts = await readBack(bytes);
    expect(parts.map(({ text }) => text.trim())).toEqual(['Zoë', 'Жанна', 'ok']);
    expect(parts.map(({ x }) => x)).toEqual(parts.map(({ x }) => x).sort((a, b) => a - b));
  });

  it('bring no font along that they do not need', async () => {
    editorWith([stamp({ font: font('Lato') })]);
    expect(namesIn(await exported())).toEqual(['Lato']);
  });

  it('are left out when no font has them, and never drawn as a box', async () => {
    editorWith([stamp({ text: 'OK', date: undefined })], SMALL);
    const plain = await inkOn(await exported());
    editorWith([stamp({ text: 'O✓K已', date: undefined })], SMALL);
    const bytes = await exported();
    expect((await readBack(bytes)).map(({ text }) => text)).toEqual(['OK']);
    expect((await inkOn(bytes)).w).toBe(plain.w);
  });
});

describe('a redaction over a stamp', () => {
  const MARKER = 'ZEBRAMARKER';
  const redaction = element({ id: 2, type: 'redact', pageId: 'p1', x: 0, y: 0, w: 400, h: 300 });
  const saysMarker = async (bytes: Uint8Array) => (await readBack(bytes)).some(({ text }) => text.includes(MARKER));

  it('leaves nothing of its words in the file', async () => {
    const marked = stamp({ text: MARKER, date: MARKER });
    editorWith([marked]);
    expect(await saysMarker(await exported())).toBe(true);
    editorWith([marked, redaction]);
    const bytes = await exported();
    expect(await saysMarker(bytes)).toBe(false);
    expect(contains(bytes, MARKER)).toBe(false);
    // Neither as letters of a font nor as the font itself.
    expect(everything(bytes)).not.toContain('/FontFile2');
  });

  it('leaves a stamp that was put on top of it', async () => {
    editorWith([redaction, stamp({ text: 'CHECKED', date: undefined })] as EditorElement[]);
    expect((await readBack(await exported())).map(({ text }) => text)).toEqual(['CHECKED']);
  });
});
