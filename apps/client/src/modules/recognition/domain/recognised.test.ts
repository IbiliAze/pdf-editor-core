////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, type Page } from '../../document/domain';
import { findingsOn } from '../../search/application/findKinds';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { PlacedLine } from './picture';
import { frameOn, packed, recognisedOn, sourcePageOf, textOf, unpacked, type RecognisedPage } from './recognised';
////////////////////////////////////////////////////////////////////////////////////////??

const line = (text: string, left: number, baseline: number, opens = false): PlacedLine => {
  let at = left;
  const words = text.split(' ').map(word => {
    const from = at;
    at += word.length * 5 + 3;
    return { text: word, left: from, right: at - 3 };
  });
  return { words, baseline, top: baseline - 8, bottom: baseline + 2, size: 11, opens };
};
const LINES = [line('Dear Kowalski,', 40, 50, true), line('thank you for', 40.3, 80.2, true), line('the boat.', 40, 94)];
/** A page of 400 by 300 before it is turned. */
const scan = (over: Partial<Page> = {}): Page => {
  const isOnItsSide = ((over.rotation ?? 0) + (over.intrinsicRotation ?? 0)) % 180 !== 0;
  const [page] = blankPages(1, isOnItsSide ? { width: 300, height: 400 } : undefined);
  return { ...page, source: { kind: 'pdf', docId: 'd', pageIndex: 3 }, ...over };
};
const read = (over: { turn?: number; lean?: number } = {}): RecognisedPage => ({
  sure: 90,
  unsure: 0,
  runs: [{ turn: 0, lean: 0, ...over, ...packed(LINES) }],
});

describe('what is kept of the words', () => {
  it('is their text, with an empty line between paragraphs, and one row of whole numbers', () => {
    const { text, places } = packed(LINES);
    expect(text).toBe('Dear Kowalski,\n\nthank you for\nthe boat.');
    expect(places.every(Number.isInteger)).toBe(true);
    // Four for a line and two for a word.
    expect(places).toHaveLength(3 * 4 + 7 * 2);
  });

  it('gives the lines back, by paragraph, to a tenth of a point', () => {
    const back = unpacked(packed(LINES));
    expect(back.map(paragraph => paragraph.length)).toEqual([1, 2]);
    back.flat().forEach((found, i) => {
      expect(found.words.map(({ text }) => text)).toEqual(LINES[i].words.map(({ text }) => text));
      expect(found.opens).toBe(LINES[i].opens);
      expect(found.baseline).toBeCloseTo(LINES[i].baseline, 5);
      expect(found.top).toBeCloseTo(LINES[i].top, 5);
      expect(found.words.at(-1)!.right).toBeCloseTo(LINES[i].words.at(-1)!.right, 1);
    });
  });

  it('is nothing for a page without words', () => {
    expect(packed([])).toEqual({ text: '', places: [] });
    expect(unpacked({ text: '', places: [] })).toEqual([]);
  });

  it('belongs to the page of the file, so that a copy of the page has it too', () => {
    const parts = { recognised: { 'd:3': read() } };
    expect(recognisedOn(scan(), parts)).toBe(recognisedOn(scan({ id: 'copy', rotation: 90 }), parts));
    expect(recognisedOn(scan({ source: { kind: 'pdf', docId: 'd', pageIndex: 4 } }), parts)).toBeUndefined();
    expect(sourcePageOf(blankPages(1)[0])).toBeUndefined();
    expect(recognisedOn(blankPages(1)[0], parts)).toBeUndefined();
    expect(recognisedOn(scan(), {})).toBeUndefined();
  });
});

describe('the words as lines of the page', () => {
  it('say that they were recognised, and where each word ends', () => {
    const { lines, blocks } = textOf(scan(), read());
    expect(lines.map(({ id, text, recognised }) => [id, text, recognised])).toEqual([
      ['p1:r0', 'Dear Kowalski,', true],
      ['p1:r1', 'thank you for', true],
      ['p1:r2', 'the boat.', true],
    ]);
    const [dear, gap, kowalski] = lines[0].spans;
    expect([dear.str, gap.str, kowalski.str]).toEqual(['Dear', ' ', 'Kowalski,']);
    expect(lines[0].spans.map(({ str }) => str).join('')).toBe(lines[0].text);
    expect(dear.extent.right).toBeCloseTo(60, 1);
    expect([gap.x, gap.extent.right]).toEqual([dear.extent.right, kowalski.x]);
    // Nobody is told where a single letter is, because it is not known.
    expect(lines.flatMap(({ spans }) => spans).some(span => 'edges' in span)).toBe(false);
    // A paragraph of one line is no block.
    expect(blocks.map(({ lineIds }) => lineIds)).toEqual([['p1:r1', 'p1:r2']]);
    expect(blocks[0].pitch).toBeCloseTo(13.8, 1);
    expect([lines[1].blockId, lines[0].blockId]).toEqual([blocks[0].id, undefined]);
  });

  it('reach over the highest letter and under the lowest, also where a line has neither', () => {
    const [{ spans, baseline }] = textOf(scan(), read()).lines;
    expect(spans[0].extent.top).toBeLessThanOrEqual(baseline - 0.95 * 11);
    expect(spans[0].extent.bottom).toBeGreaterThanOrEqual(baseline + 0.25 * 11);
  });

  it('go on counting from one way that the lines run to the next', () => {
    const [level] = read().runs;
    const both: RecognisedPage = { ...read(), runs: [level, { ...level, turn: 270 }] };
    const { lines, blocks } = textOf(scan(), both);
    expect(new Set(lines.map(({ id }) => id)).size).toBe(6);
    expect(new Set(blocks.map(({ id }) => id)).size).toBe(2);
    expect(lines.map(({ angle }) => angle)).toEqual([0, 0, 0, 90, 90, 90]);
  });
});

describe('a page that was turned since', () => {
  /** Where the first word begins on the page. */
  const start = (page: Page, how?: { turn?: number; lean?: number }) => {
    const [first] = textOf(page, read(how)).lines;
    return { ...framePoint(first, first.x, first.baseline), angle: first.angle };
  };

  it.each([
    [0, { x: 40, y: 50, angle: 0 }],
    [90, { x: 250, y: 40, angle: 90 }],
    [180, { x: 360, y: 250, angle: 180 }],
    [270, { x: 50, y: 360, angle: -90 }],
  ] as const)('by %i degrees takes its words with it', (rotation, place) => {
    const found = start(scan({ rotation }));
    expect(found.x).toBeCloseTo(place.x, 5);
    expect(found.y).toBeCloseTo(place.y, 5);
    expect(found.angle).toBe(place.angle);
  });

  it('has them in place when it was read turned, by its file or by hand', () => {
    expect(start(scan({ intrinsicRotation: 90 }), { turn: 90 })).toEqual({ x: 40, y: 50, angle: 0 });
    const back = start(scan({ intrinsicRotation: 90, rotation: 270 }), { turn: 90 });
    expect(back.x).toBeCloseTo(50, 5);
    expect(back.y).toBeCloseTo(260, 5);
    expect(back.angle).toBe(-90);
  });

  it('keeps the lean of its lines', () => {
    expect(frameOn(scan(), { turn: 0, lean: 2 })).toEqual({ angle: 2, du: 0, dv: 0 });
    expect(frameOn(scan({ rotation: 90 }), { turn: 0, lean: 2 }).angle).toBe(92);
    const { x, y } = start(scan(), { lean: 2 });
    expect(Math.hypot(x, y)).toBeCloseTo(Math.hypot(40, 50), 1);
  });
});

describe('the same words on two lines', () => {
  const TWICE = [line('jane@example.com wrote', 40, 50, true), line('jane@example.com again', 40, 80, true)];
  const twice = (over: { turn?: number; lean?: number } = {}): RecognisedPage => ({
    sure: 90,
    unsure: 0,
    runs: [{ turn: 0, lean: 0, ...over, ...packed(TWICE) }],
  });
  const namesOn = (page: Page, kept = twice()): string[] =>
    findingsOn({ pageId: page.id, text: textOf(page, kept) }, {}, { words: ['jane'], wholeWord: false }).map(({ id }) => id);

  it('are two findings, so that one can be left out and the other not', () => {
    const names = namesOn(scan());
    expect(names).toHaveLength(4);
    expect(new Set(names).size).toBe(4);
  });

  it('keep their names when the page is turned, and when its text is put together again', () => {
    for (const kept of [twice(), twice({ turn: 90, lean: 2 })]) {
      const names = namesOn(scan(), kept).toSorted();
      expect(namesOn(scan(), kept).toSorted()).toEqual(names);
      for (const rotation of [90, 180, 270] as const) expect(namesOn(scan({ rotation }), kept).toSorted()).toEqual(names);
    }
  });

  it('begin where a line of the file would, counted from the bottom left', () => {
    const [level] = textOf(scan(), twice()).lines;
    expect([level.pdfX, level.pdfBaseline, level.pdfAngle]).toEqual([40, 250, 0].map(value => expect.closeTo(value, 5)));
    // It was read with the page turned by 90, so in the file it climbs.
    const [turned] = textOf(scan({ rotation: 90 }), twice({ turn: 90 })).lines;
    expect([turned.pdfX, turned.pdfBaseline, turned.pdfAngle]).toEqual([50, 40, 90].map(value => expect.closeTo(value, 5)));
  });
});
