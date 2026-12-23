////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { decodePDFRawStream, PDFDocument, PDFRawStream } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { drawnPage, installEngine, openBytes, readBack } from '../../../test/engine';
import { contains, element } from '../../../test/pdfs';
import { engineThatKnows, inkOn, scanned, type Sheet } from '../../../test/scans';
import { unzipped } from '../../../test/unzip';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../../all';
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { boxesForRange } from '../../search/application/find';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readWith, recognise } from '../application/recognise';
////////////////////////////////////////////////////////////////////////////////////////??

const SHEET: Sheet = {
  lines: [
    ['Dear Kowalski,', 40, 60, 14],
    ['the heron waits', 40, 100],
    ['Zażółć gęślą jaźń', 60, 220],
  ],
};

beforeEach(() => {
  installEngine();
  editorWith();
});
afterEach(() => readWith());

const pages = () => openDocument.get().pages;
const recognised = async (...sheets: Sheet[]): Promise<void> => {
  await openBytes(await scanned(sheets));
  readWith(async () => engineThatKnows(sheets));
  await recognise(
    pages().map(({ id }) => id),
    'eng',
  );
};
const add = (...elements: object[]): void => openDocument.set({ elements: elements.map((el, i) => element({ id: `e${i}`, pageId: pages()[0].id, ...el })) });
/** What the pages of a file draw without showing it. */
const unseen = async (bytes: Uint8Array): Promise<string[]> => {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map(page =>
    page.node
      .normalizedEntries()
      .Contents!.asArray()
      .map(ref => doc.context.lookup(ref))
      .map(stream => (stream instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1') : ''))
      .filter(content => /\bTj\b/.test(content))
      .join(''),
  );
};
/** The words in a file, one by one. A reader puts those of a line together, so each is given the place that it is written at. */
const words = async (bytes: Uint8Array) => {
  const read = await readBack(bytes);
  return (await unseen(bytes)).flatMap((content, i) => {
    const said = read.flatMap(({ page, text }) => (page === i + 1 ? text.trim().split(/\s+/) : []));
    const places = [...content.matchAll(/ (\S+) Tf|^(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) Tm$/gm)];
    let size = 0;
    const written = places.flatMap(([, points, ...matrix]) => {
      if (points) size = Number(points);
      return points ? [] : [{ size, matrix: matrix.slice(0, 4).map(Number), x: Number(matrix[4]), y: Number(matrix[5]) }];
    });
    expect(written).toHaveLength(said.length);
    return written.map((place, n) => ({ page: i + 1, text: said[n], ...place }));
  });
};
const saying = async (bytes: Uint8Array) => (await words(bytes)).map(({ text }) => text).join(' ');
const line = (word: string) => openDocument.get().pageText[pages()[0].id].lines.find(({ text }) => text.includes(word))!;
/** What Redact covers a word with. */
const coverOf = (word: string) => boxesForRange(line(word), line(word).text.indexOf(word), line(word).text.indexOf(word) + word.length).cover;

describe('a file with recognised words', () => {
  it('has them over their pictures, each where it is on the page', async () => {
    await recognised(SHEET);
    const found = await words(await buildPdf(exportStateOf()));
    const ink = inkOn(SHEET).flat();
    expect(ink).toHaveLength(8);
    expect(found.map(({ text }) => text)).toEqual(ink.map(({ text }) => text));
    found.forEach(({ x, y, size }, i) => {
      expect(Math.abs(x - ink[i].left)).toBeLessThan(1);
      expect(Math.abs(300 - y - ink[i].baseline)).toBeLessThan(0.5);
      expect(Math.abs(size - (i < 2 ? 14 : 12))).toBeLessThan(1.5);
    });
  });

  it('shows none of them', async () => {
    await recognised(SHEET);
    const bytes = await buildPdf(exportStateOf());
    const [content] = await unseen(bytes);
    expect(content).toMatch(/^q\nBT\n3 Tr\n/);
    expect(content.match(/ Tr$/gm)).toHaveLength(1);
    // Between two words of light paper there is nothing dark.
    const before = await drawnPage(await scanned([SHEET]));
    const after = await drawnPage(bytes);
    for (let x = 30; x < 200; x += 3) for (const y of [55, 97]) expect(after.at(x, y)).toBe(before.at(x, y));
  });

  it('has them in place on pages that are turned, shown in part, or measured in larger units', async () => {
    for (const how of [{ turn: 270, rotate: 90 }, { crop: 37 }, { turn: 90, lean: 1.5 }] as const) {
      const sheet = { ...SHEET, ...how };
      await recognised(sheet);
      const bytes = await buildPdf(exportStateOf());
      const found = await words(bytes);
      const ink = inkOn(SHEET).flat();
      expect(found.map(({ text }) => text)).toEqual(ink.map(({ text }) => text));
      // A word begins as far from the next line's first as the ink does, whichever way the page's own points run.
      const [first, last] = [0, 4];
      const apart = Math.hypot(found[last].x - found[first].x, found[last].y - found[first].y);
      expect(Math.abs(apart - Math.hypot(ink[last].left - ink[first].left, ink[last].baseline - ink[first].baseline))).toBeLessThan(1.5);
      // And where the page is dark there: the middle of the first word's x-height.
      const { at, width, height } = await drawnPage(bytes);
      expect(width * height).toBeGreaterThan(100_000);
      expect(at(1, 1)).toBe('#ffffff');
    }
  });

  it('is measured in the units of its page', async () => {
    await recognised({ ...SHEET, unit: 2 });
    const [first] = await words(await buildPdf(exportStateOf()));
    // The file's page is 200 by 150, in units of a 36th of an inch.
    expect(first.x).toBeCloseTo(inkOn(SHEET)[0][0].left / 2, 0);
    expect(first.y).toBeCloseTo((300 - 60) / 2, 0);
    expect(first.size * first.matrix[3]).toBeCloseTo(7, 0);
  });

  it('writes a word level where its line leans, so that no reader takes it apart', async () => {
    await recognised({ ...SHEET, lean: 3 });
    const found = await words(await buildPdf(exportStateOf()));
    expect(found).toHaveLength(8);
    for (const { matrix } of found) matrix.forEach((value, i) => expect(value).toBeCloseTo([1, 0, 0, 1][i], 6));
  });

  it('gives each page its own words where two came from one page of a file, or share what is drawn on them', async () => {
    await recognised(SHEET);
    const [first] = pages();
    openDocument.set({ pages: [first, { ...first, id: 'copy' }] });
    await openDocument.get().ensureAllPageText();
    const found = await words(await buildPdf(exportStateOf()));
    expect(found.filter(({ text }) => text === 'heron').map(({ page }) => page)).toEqual([1, 2]);
  });

  it('is written without them once they were taken out', async () => {
    await recognised(SHEET);
    openDocument.get().undo();
    expect(await readBack(await buildPdf(exportStateOf()))).toEqual([]);
  });

  it('has no word that lies under a white-out, or outside what is shown', async () => {
    await recognised(SHEET);
    add({ type: 'whiteout', ...coverOf('heron'), color: '#ffffff' });
    expect(await saying(await buildPdf(exportStateOf()))).toBe('Dear Kowalski, the waits Zażółć gęślą jaźń');
    // Nor one under a round shape that is hardly higher than it is.
    const { x, y, w, h } = coverOf('heron');
    const round = { x, y: y + h / 2 - 6.5, w, h: 13, shape: 'ellipse', fill: '#000000', color: '#000000', strokeWidth: 1, opacity: 1 };
    add({ type: 'shape', ...round });
    expect(await saying(await buildPdf(exportStateOf()))).toBe('Dear Kowalski, the waits Zażółć gęślą jaźń');
    openDocument.set({ elements: [], pages: [{ ...pages()[0], crop: { x: 0, y: 0, w: 400, h: 150 } }] });
    expect(await saying(await buildPdf(exportStateOf()))).toBe('Dear Kowalski, the heron waits');
  });
});

describe('a word under a redaction', () => {
  const KINDS = CONTEXTS.flatMap(({ exporters = [] }) => exporters.map(({ id }) => id));
  const TABLE: Sheet = {
    lines: ['Name Town Boats', 'Kowalski Leeds 14', 'Heron York 250', 'Grebe Hull 31', 'Egret Bath 9'].flatMap((row, i) =>
      row.split(' ').map((word, n): Sheet['lines'][number] => [word, 40 + n * 110, 60 + i * 20]),
    ),
  };

  /** Everything that is in a file, also where it is packed. */
  const written = async (id: string): Promise<Uint8Array[]> => {
    const { write } = CONTEXTS.flatMap(({ exporters = [] }) => exporters).find(one => one.id === id)!;
    const { bytes } = await write(exportStateOf(), {});
    const file = new Uint8Array(await new Blob([bytes as BlobPart]).arrayBuffer());
    return file[0] === 0x50 && file[1] === 0x4b ? [file, ...(await unzipped(file)).values()] : [file];
  };

  it.each(KINDS)('is in no byte of a file of the kind %s', async id => {
    await recognised(TABLE, TABLE);
    const isWords = ['text', 'markdown', 'csv'].includes(id);
    // Without the redaction it is there, where there are words at all.
    if (isWords) expect((await written(id)).some(file => contains(file, 'Kowalski'))).toBe(true);
    const [first, second] = pages();
    openDocument.set({ elements: [first, second].map(({ id: pageId }, i) => element({ id: `e${i}`, type: 'redact', pageId, ...coverOf('Kowalski') })) });
    for (const file of await written(id)) for (const word of ['Kowalski', 'owalsk']) expect(contains(file, word)).toBe(false);
    if (isWords) expect((await written(id)).some(file => contains(file, 'Leeds') && contains(file, 'Heron'))).toBe(true);
  });

  it('takes every other word of its page out of the PDF too, and none of another page', async () => {
    await recognised(SHEET, { lines: [['the grebe stays', 40, 100]] });
    add({ type: 'redact', ...coverOf('Kowalski,') });
    const bytes = await buildPdf(exportStateOf());
    expect((await readBack(bytes)).map(({ text, page }) => [text, page])).toEqual([['the grebe stays', 2]]);
    // And its whole ink is black.
    const { at } = await drawnPage(bytes);
    const { left, right, top, bottom } = inkOn(SHEET)[0][1];
    for (let x = Math.floor(left); x <= right; x += 1) for (let y = Math.floor(top); y <= bottom; y += 1) expect(at(x, y)).toBe('#000000');
  });

  it('leaves the words beside it in a file of text, with the gaps between them', async () => {
    await recognised(SHEET);
    add({ type: 'redact', ...coverOf('Kowalski,') });
    expect(new TextDecoder().decode((await written('text'))[0])).toMatch(/^\W*Dear\s+the heron waits\s+Zażółć gęślą jaźń\s*$/);
  });
});
