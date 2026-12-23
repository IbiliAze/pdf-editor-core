////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFNumber, PDFOperator, PDFOperatorNames, rgb, type PDFPage } from 'pdf-lib';
import { beforeEach, describe as group, expect, it } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { added, comparedWith, LEASE, pdf, rows, scanOf, told } from '../../../test/comparedFiles';
import { freshEditor } from '../../../test/editor';
import { canvasOf, installEngine, openBytes, written } from '../../../test/engine';
import { scanned } from '../../../test/scans';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  installEngine();
  freshEditor();
});

group('two PDFs', () => {
  it('says nothing when they are the same, and when only the program that wrote them is another', async () => {
    const lines = rows(LEASE);
    expect(await told(await pdf([lines]), await pdf([lines]))).toEqual([]);
    // The same words, each written by itself, and a hair to the side.
    const doc = await written([{ lines: lines.map(([text, x, y]) => [text, x + 0.3, y + 0.2]) }], { wholeFont: true });
    expect(await comparedWith(await doc.save())).toEqual([]);
  });

  it('finds a number, and a “not” that was taken out', async () => {
    const other = LEASE.map(line => line.replace('30', '60').replace('not ', ''));
    expect(await told(await pdf([rows(other)]), await pdf([rows(LEASE)]))).toEqual([
      'Page 1: “30 days” became “60 days”',
      'Page 1: “not” was taken out of “landlord shall not be liable”',
    ]);
  });

  it('finds a drawing that was put in, taken out and changed, and one that moved with its text is none', async () => {
    const box =
      (x: number, y: number, h = 40) =>
      (page: PDFPage) =>
        page.drawRectangle({ x, y, width: 60, height: h, borderColor: rgb(0, 0, 0.5), borderWidth: 1 });
    const plain = await pdf([rows(LEASE)]);
    const drawn = await pdf([rows(LEASE)], box(300, 60));
    expect(await told(drawn, plain)).toEqual(['Page 1: A picture or drawing was put in at the bottom right']);
    expect(await told(plain, drawn)).toEqual(['Page 1: A picture or drawing was taken out at the bottom right']);
    expect(await told(drawn, await pdf([rows(LEASE)], box(300, 60, 25)))).toEqual(['Page 1: A picture or drawing looks different at the bottom right']);
    const lower = await pdf([[['A line that was put in at the top.', 40, 250], ...rows(LEASE, 40, 232)]], box(300, 122));
    expect(await told(lower, await pdf([rows(LEASE)], box(300, 140)))).toEqual(['Page 1: “A line that was put in at the top.” was put in']);
  });

  it('finds words in another colour, words that were crossed out, and words that were marked', async () => {
    const plain = await pdf([rows(LEASE)]);
    const width = 90;
    const crossed = await pdf([rows(LEASE)], page => page.drawLine({ start: { x: 40, y: 236 }, end: { x: 40 + width, y: 236 }, thickness: 0.8 }));
    expect(await told(crossed, plain)).toEqual(['Page 1: “The landlord” was crossed out or underlined']);
    expect(await told(plain, crossed)).toEqual(['Page 1: “The landlord” is no longer crossed out or underlined']);
    const marked = await pdf([rows(LEASE)], page => page.drawRectangle({ x: 40, y: 228, width, height: 16, color: rgb(1, 0.95, 0.4), opacity: 0.5 }));
    expect((await told(marked, plain))[0]).toMatch(/^Page 1: “The landlord.*” has another colour behind it/);
  });

  it('finds a page that was put in, and compares the ones after it with their own', async () => {
    const page = (n: number) => rows(LEASE.map(line => `${n} ${line.replaceAll('the', `the ${n}${n}`)}`));
    const inserted = rows(['An annex that nobody had seen before now.', 'It has a list of the furniture in the house.', 'One table and six chairs, one lamp.']);
    expect(await told(await pdf([page(1), inserted, page(2), page(3)]), await pdf([page(1), page(2), page(3)]))).toEqual(['Page 2: This page was put in']);
  });
});

group('the document as it is now', () => {
  it('compares what was changed here, and never the words that a change lies over', async () => {
    const bytes = await pdf([rows(LEASE)]);
    await openBytes(bytes);
    added({ type: 'whiteout', x: 36, y: 54, w: 330, h: 18, color: '#ffffff' });
    const lines = await comparedWith(bytes);
    expect(lines).toEqual(['Page 1: “The landlord shall not be liable for loss of trade.” was taken out']);
  });

  it('compares only what is shown of a page that was cropped', async () => {
    const bytes = await pdf([rows(LEASE)]);
    await openBytes(bytes);
    const [page] = openDocument.get().pages;
    openDocument.set({ pages: [{ ...page, crop: { x: 0, y: 0, w: 400, h: 60 } }] });
    const lines = await comparedWith(bytes);
    expect(lines).toContain('Page 1: The page has another size: 141 × 106 mm became 141 × 21 mm');
    expect(lines.join()).toContain('The landlord shall not be liable for loss of trade. Either side');
  });

  it('says that a place is redacted, and not what the other file has there', async () => {
    const bytes = await pdf([rows(LEASE.map(line => line.replace('tenant', 'Marker')))]);
    await openBytes(bytes);
    // Over “Marker pays the rent”.
    added({ type: 'redact', x: 62, y: 38, w: 110, h: 16 });
    const lines = await comparedWith(await pdf([rows(LEASE.map(line => line.replace('tenant', 'Marker').replace('writing', 'person')))]));
    expect(lines.join('\n')).not.toMatch(/Marker/);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('redacted');
    expect(lines[1]).toBe('Page 1: “person” became “writing”');
  });
});

group('what is redacted', () => {
  /** A scan has no words to be matched, and all the same nobody may read elsewhere what is redacted beside it. */
  it('is not quoted from another page when its own is compared as a picture only', async () => {
    const lines = (last: string): [string, number, number][] => Array.from({ length: 8 }, (_, i) => [i === 7 ? last : LEASE[i % 4], 40, 250 - i * 18]);
    const [first, second] = [lines('The keys are with Marker Person.'), rows(LEASE.map(line => line.replaceAll('the', 'this')))];
    await openBytes(await pdf([first, second]));
    added({ type: 'redact', x: 134, y: 300 - 250 + 7 * 18 - 12, w: 100, h: 16 });
    const [scan, signed] = [await PDFDocument.load(await scanOf(await pdf([first]))), await pdf([[...second, ['Marker Person has the keys.', 40, 170]]])];
    const [page] = await scan.copyPages(await PDFDocument.load(signed), [0]);
    scan.addPage(page);
    const list = await comparedWith(await scan.save());
    expect(list.join('\n')).not.toMatch(/Marker|Person/);
    expect(list).toContain('Page 2: “[redacted] has the keys.” was taken out');
  });
});

group('pages that are pictures', () => {
  group('and are both scans', () => {
    const lines = (days: string): [string, number, number][] => LEASE.map((text, i) => [text.replace('30', days), 40, 50 + i * 18]);
    const scan = () => scanned([{ lines: lines('30') }]);
    const NOTE = 'Page 1: This page has no text that can be read, as with a scan. It was compared as a picture only.';

    it('compares them by how they look, and says so', async () => {
      const bytes = await scan();
      expect(await told(bytes, bytes)).toEqual([NOTE]);
    });

    it('finds what was changed in one', async () => {
      const other = await told(await scan(), await scanned([{ lines: lines('80') }]));
      expect(other).toHaveLength(2);
      expect(other[0]).toBe('Page 1: The page looks different at the top');
    });

    it('says nothing of a sheet that lay a little to the side', async () => {
      expect(await told(await scan(), await scanned([{ lines: lines('30').map(([text, x, y]) => [text, x + 3, y + 2]) }]))).toEqual([NOTE]);
    });
  });

  it.each([
    ['30', []],
    ['60', ['Page 1: The page looks different at the top', 'Page 1: The page looks different in the middle']],
  ])('compares a scan with the page that it was made of as pictures, and says that it has no text: %s days', async (now, changes) => {
    const lines: [string, number, number][] = Array.from({ length: 8 }, (_, i) => [LEASE[i % 4], 40, 50 + i * 18]);
    const page = (days: string) => pdf([lines.map(([text, x, y]) => [text.replace('30', days), x, 300 - y])]);
    const NOTE = 'Page 1: This page has no text that can be read in the earlier PDF, as with a scan. It was compared as a picture only.';
    expect(await told(await page(now), await scanOf(await page('30')))).toEqual([...changes, NOTE]);
  });
});

group('pages that lie another way', () => {
  it('says that a page was turned, and still compares it', async () => {
    const plain = await pdf([rows(LEASE)]);
    const turned = await pdf([rows(LEASE.map(line => line.replace('30', '60')))], page => page.setRotation(degrees(90)));
    expect(await told(turned, plain)).toEqual(['Page 1: The page was turned by a quarter to the right', 'Page 1: “30 days” became “60 days”']);
  });
});

group('what nobody sees', () => {
  it('leaves out words that are drawn invisibly, cut away, or painted over', async () => {
    const plain = await pdf([rows(LEASE)]);
    const unseen = await pdf([[...rows(LEASE), ['Hidden words under a white field.', 40, 100]]], page => {
      page.drawRectangle({ x: 30, y: 90, width: 300, height: 24, color: rgb(1, 1, 1) });
      page.pushOperators(PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)]));
      page.drawText('An invisible layer of words', { x: 40, y: 60, size: 12 });
    });
    expect(await told(unseen, plain)).toEqual([]);
    expect(canvasOf(1, 1).width).toBe(1);
  });
});
