////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { installEngine, openBytes, openWritten, readBack } from '../../../test/engine';
import { contains } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type DocDecorations, type NumberPosition, type Rect } from '../../document';
import { redactRect } from '../../redaction';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
////////////////////////////////////////////////////////////////////////////////////////??

const HELVETICA = { family: 'Helvetica', bold: false, italic: false } as const;
const ARIMO = { family: 'Arimo', bold: false, italic: false } as const;
const watermark = { text: 'DRAFT', font: HELVETICA, size: 40, color: '#ff0000', opacity: 0.3, angle: 0, pages: 'all' };
const pageNumbers = {
  template: 'Page {n} of {N}',
  position: 'bc' as NumberPosition,
  font: HELVETICA,
  size: 10,
  color: '#000000',
  margin: 20,
  startAt: 1,
  pages: 'all',
};
const bates = {
  prefix: 'EX',
  digits: 6,
  first: 7,
  suffix: '',
  position: 'br' as NumberPosition,
  font: HELVETICA,
  size: 10,
  color: '#000000',
  margin: 20,
  pages: 'all',
};
const band = { left: '{filename}', center: '', right: '', font: HELVETICA, size: 10, color: '#000000', margin: 20, pages: 'all' };

const exported = async (decorations: DocDecorations, count = 2) => {
  editorWith([], blankPages(count));
  openDocument.set({ decorations, fileName: 'letter' });
  return readBack(await buildPdf(exportStateOf()));
};

beforeEach(installEngine);

describe('a watermark', () => {
  it('stands across the middle of the pages it is for', async () => {
    const found = await exported({ watermark: { ...watermark, pages: '2' } });
    expect(found).toMatchObject([{ page: 2, text: 'DRAFT', size: 40 }]);
    const [{ x, y }] = found;
    // 400 by 300, and the word is 133.3 wide: as far to the left of the middle as to the right, and about half its height below it.
    expect(x).toBeCloseTo((400 - 133.3) / 2, 1);
    expect(y).toBeCloseTo(150 - 40 * 0.35, 1);
  });

  it('turns about the middle', async () => {
    const [level] = await exported({ watermark }, 1);
    const [turned] = await exported({ watermark: { ...watermark, angle: 90 } }, 1);
    expect(level.x).toBeLessThan(150);
    expect(turned.x).toBeGreaterThan(180);
    expect(turned.size).toBeCloseTo(40);
  });

  it('is set in a font that has the letters its own lacks', async () => {
    expect((await exported({ watermark: { ...watermark, text: 'Dla Łukasza' } }, 1))[0].text).toBe('Dla Łukasza');
    expect((await exported({ watermark: { ...watermark, text: 'Dla Łukasza', font: ARIMO } }, 1))[0].text).toBe('Dla Łukasza');
  });
});

describe('page numbers', () => {
  it('count from where they are told to', async () => {
    expect((await exported({ pageNumbers: { ...pageNumbers, startAt: 5 } })).map(({ text }) => text)).toEqual(['Page 5 of 6', 'Page 6 of 6']);
  });

  it.each<[NumberPosition, (x: number) => boolean, (y: number) => boolean]>([
    ['tl', x => x === 20, y => y > 260],
    ['tr', x => x > 300, y => y > 260],
    ['bc', x => x > 150 && x < 200, y => y < 40],
  ])('stand where they are put: %s', async (position, across, up) => {
    const [{ x, y }] = await exported({ pageNumbers: { ...pageNumbers, position } }, 1);
    expect([across(x), up(y)]).toEqual([true, true]);
  });
});

describe('Bates numbers', () => {
  it('stand on every page that gets one, each its own', async () => {
    const found = await exported({ bates: { ...bates, pages: '1, 3' } }, 3);
    expect(found.map(({ page, text }) => [page, text])).toEqual([
      [1, 'EX000007'],
      [3, 'EX000008'],
    ]);
    expect(found[0].x).toBeGreaterThan(300);
    expect(found[0].y).toBeLessThan(40);
  });

  it('are those of the whole document when only some of its pages are written, so that no two files have the same', async () => {
    editorWith([], blankPages(4));
    openDocument.set({ decorations: { bates } });
    const part = await readBack(await buildPdf(exportStateOf(), { pageIds: ['p3', 'p4'] }));
    expect(part.map(({ text }) => text)).toEqual(['EX000009', 'EX000010']);
  });

  it('stand on a page that leaves as a picture too, over the picture', async () => {
    editorWith([], blankPages(2));
    openDocument.set({ decorations: { bates }, elements: [redactRect('p1', { x: 300, y: 250, w: 100, h: 50 })] });
    expect((await readBack(await buildPdf(exportStateOf()))).map(({ text }) => text)).toEqual(['EX000007', 'EX000008']);
  });

  it('leave nothing of what was under a redaction, also when they stand on it', async () => {
    // Standard letters, which stand in the file as themselves. The words are where the number comes.
    const doc = await PDFDocument.create();
    doc.addPage([400, 300]).drawText('MARKERWORD', { x: 300, y: 20, size: 12, font: await doc.embedFont(StandardFonts.Helvetica) });
    const before = await doc.save();
    expect(contains(before, 'MARKERWORD')).toBe(true);
    freshEditor();
    await openBytes(before);
    const [{ id, width, height }] = openDocument.get().pages;
    openDocument.set({ decorations: { bates }, elements: [redactRect(id, { x: 0, y: height - 60, w: width, h: 60 })] });
    const after = await buildPdf(exportStateOf());
    expect(contains(after, 'MARKERWORD')).toBe(false);
    expect((await readBack(after)).map(({ text }) => text)).toEqual(['EX000007']);
  });
});

describe('a header and a footer', () => {
  it('have three places each, filled in for the page', async () => {
    const found = await exported({ header: { ...band, center: '{n}', right: '{date}' }, footer: { ...band, left: '', right: '{n}/{N}', pages: '1' } });
    expect(found.filter(({ page }) => page === 1).map(({ text }) => text)).toEqual(['letter', '1', new Date().toLocaleDateString(), '1/2']);
    expect(found.filter(({ page }) => page === 2)).toHaveLength(3);
    expect(found[0].y).toBeGreaterThan(260);
    expect(found[3].y).toBeLessThan(40);
  });

  it('are nothing when nothing was typed', async () => {
    expect(await exported({ header: { ...band, left: ' ' } })).toEqual([]);
  });
});

describe('on a page that is turned', () => {
  it('they stand upright for whoever reads it', async () => {
    editorWith();
    await openWritten([{ rotate: 90, lines: [] }], 'turned.pdf');
    openDocument.set({ decorations: { header: band } });
    const [{ text, x, y }] = await readBack(await buildPdf(exportStateOf()));
    expect(text).toBe('turned');
    // The top left corner of what is seen is the bottom left one of the page as it is in the file.
    expect(x).toBeLessThan(40);
    expect(y).toBeCloseTo(20, 1);
  });
});

describe('on a page that was cropped', () => {
  const everywhere: DocDecorations = {
    watermark: { ...watermark, angle: 30 },
    pageNumbers: { ...pageNumbers, position: 'tr' },
    bates,
    header: { ...band, right: '' },
    footer: { ...band, center: 'foot', left: 'a' },
  };
  /** Where each of them stands, counted from the corner of what is shown, in the page as it is in the file. */
  const standing = async (size: [number, number], rotate: number, crop?: Rect) => {
    freshEditor();
    const made = await PDFDocument.create();
    made.addPage(size).setRotation(degrees(rotate));
    // A page of a file that has none of its own words is as good as a blank one, and is turned as it says.
    made.addPage(size).setRotation(degrees(rotate));
    await openBytes(await made.save(), 'letter.pdf');
    openDocument.set({ decorations: everywhere, pages: openDocument.get().pages.map(page => (crop ? { ...page, crop } : page)) });
    const bytes = await buildPdf(exportStateOf());
    const { x: left, y: foot } = (await PDFDocument.load(bytes)).getPage(1).getCropBox();
    return (await readBack(bytes))
      .filter(({ page }) => page === 2)
      .map(({ text, x, y }) => ({ text, x: Math.round((x - left) * 10) / 10, y: Math.round((y - foot) * 10) / 10 }));
  };

  it.each([0, 90, 180, 270])('all of them stand by the edges of what is shown, on a page that is turned by %s', async rotate => {
    const sideways = rotate % 180 === 90;
    const cropped = await standing([600, 500], rotate, { x: 70, y: 45, w: 320, h: 260 });
    const small = await standing(sideways ? [260, 320] : [320, 260], rotate);
    expect(small.map(({ text }) => text)).toEqual(['DRAFT', 'Page 2 of 2', 'EX000008', 'letter', 'a', 'foot']);
    expect(cropped).toEqual(small);
  });
});
