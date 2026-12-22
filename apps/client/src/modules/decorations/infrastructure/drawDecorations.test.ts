////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { installEngine, openWritten, readBack } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type DocDecorations, type NumberPosition } from '../../document';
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

  it('gives up the letters its font does not have, and not the whole file', async () => {
    expect((await exported({ watermark: { ...watermark, text: 'Dla Łukasza' } }, 1))[0].text).toBe('Dla ukasza');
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
