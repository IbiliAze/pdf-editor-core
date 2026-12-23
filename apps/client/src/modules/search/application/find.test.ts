////////////////////////////////////////////////////////////////////////////////////??TEST
import { formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { viewTransform, type FontSpec } from '../../document';
import { projectLines } from '../../text/domain/lines';
import type { RawItem } from '../../text/domain/rawText';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findInFields, findInLines } from './find';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Arimo', bold: false, italic: false };

function item(str: string, x: number, y: number, size = 10): RawItem {
  return {
    str,
    transform: [size, 0, 0, size, x, y],
    width: str.length * size * 0.5,
    fontHeight: size,
    ascent: 0.8,
    descent: 0.2,
    fontName: 'f1',
    realName: 'Arial',
    font: FONT,
    hasEOL: false,
  };
}

const vp = { transform: viewTransform([0, 0, 600, 800], 0) };
const lines = (...items: RawItem[]) => projectLines(items, vp, 'p1');

describe('findInLines', () => {
  it('finds every occurrence in a run', () => {
    const l = lines(item('the word secret appears, and secret again', 60, 700));
    const hits = findInLines(l, 'secret');
    expect(hits).toHaveLength(2);
    expect(hits[0].start).toBeLessThan(hits[1].start);
    expect(hits.every(h => h.text === 'secret')).toBe(true);
  });

  it('ignores case by default and honours match case', () => {
    const l = lines(item('Secret and secret', 60, 700));
    expect(findInLines(l, 'secret')).toHaveLength(2);
    expect(findInLines(l, 'secret', { caseSensitive: true })).toHaveLength(1);
  });

  it('matches whole words only when asked', () => {
    const l = lines(item('secretive secret', 60, 700));
    expect(findInLines(l, 'secret')).toHaveLength(2);
    expect(findInLines(l, 'secret', { wholeWord: true })).toHaveLength(1);
  });

  it('takes a sigma at the end of a word for the one in capitals', () => {
    const l = lines(item('ΠΑΠΑΔΟΠΟΥΛΟΣ και Παπαδοπουλος', 60, 700));
    expect(findInLines(l, 'Παπαδοπουλος')).toHaveLength(2);
    expect(findInLines(l, 'ΠΑΠΑΔΟΠΟΥΛΟΣ')).toHaveLength(2);
  });

  it('returns nothing for an empty query', () => {
    expect(findInLines(lines(item('anything', 60, 700)), '')).toEqual([]);
  });

  it('searches across runs and reports the page and run each hit is in', () => {
    const l = lines(item('alpha secret', 60, 700), item('beta secret', 60, 600));
    const hits = findInLines(l, 'secret');
    expect(hits).toHaveLength(2);
    expect(new Set(hits.map(h => h.lineId)).size).toBe(2);
    expect(hits.every(h => h.pageId === 'p1')).toBe(true);
  });

  it('boxes each hit inside the run it belongs to', () => {
    const l = lines(item('prefix secret suffix', 60, 700));
    const [hit] = findInLines(l, 'secret');
    const line = l[0];
    expect(hit.rect.x).toBeGreaterThanOrEqual(line.x);
    expect(hit.rect.x + hit.rect.w).toBeLessThanOrEqual(line.x + line.width + 1);
    expect(hit.rect.h).toBeCloseTo(line.height);
  });

  it('does not loop forever on a repeated single character', () => {
    const l = lines(item('aaaa', 60, 700));
    expect(findInLines(l, 'a')).toHaveLength(4);
  });

  it('boxes a hit in text that stands at an angle, where it is on the page', () => {
    const upright: RawItem = { ...item('find the secret here', 100, 200), transform: [0, 10, -10, 0, 100, 200] };
    const [hit] = findInLines(lines(upright), 'secret');
    expect(hit.angle).toBe(-90);
    // Along the page and not across it: taller than wide, and to the left of its baseline.
    expect(hit.rect.h).toBeGreaterThan(hit.rect.w * 2);
    expect(hit.rect.w).toBeCloseTo(10, 0);
    expect(hit.rect.x + hit.rect.w).toBeCloseTo(102, 0);
    expect(hit.rect.y + hit.rect.h).toBeLessThan(600);
  });
});

describe('what is covered when a match is removed', () => {
  /** How far the cover reaches past the letters to each side, over their baseline and under it, in heights of the type. */
  const OVER = { side: 0.252, top: 1.07, bottom: 0.298 };
  const exact = (str: string, edges: [number, number][]): RawItem => ({ ...item(str, 60, 700), width: edges.at(-1)?.[1] ?? 0, edges });
  /** Three narrow letters, then two wide ones. */
  const uneven = exact('illWW', [
    [0, 2],
    [2, 4],
    [4, 6],
    [6, 16],
    [16, 26],
  ]);

  it('is where the letters are, and a little over', () => {
    const [match] = findInLines(lines(uneven), 'WW');
    expect(match.rect).toMatchObject({ x: 66, w: 20 });
    // As far as a slanted letter leans, over the accents of capitals and under every tail.
    expect(match.cover.x).toBeCloseTo(66 - OVER.side * 10);
    expect(match.cover.w).toBeCloseTo(20 + 2 * OVER.side * 10);
    expect(match.cover.y).toBeCloseTo(100 - OVER.top * 10);
    expect(match.cover.h).toBeCloseTo((OVER.top + OVER.bottom) * 10);
  });

  it('is the whole piece of text when it is not known where in it the letters are', () => {
    const [match] = findInLines(lines(item('illWW', 60, 700)), 'WW');
    expect(match.rect.x).toBeGreaterThan(60);
    expect(match.cover.x).toBeCloseTo(60 - OVER.side * 10);
    expect(match.cover.w).toBeCloseTo(25 + 2 * OVER.side * 10);
  });

  it('takes from each piece what is known of it', () => {
    const [match] = findInLines(lines({ ...uneven, width: 26 }, item('abc', 86, 700)), 'WWa');
    expect(match.text).toBe('WWa');
    // From the first W, whose place is known, to the end of the piece whose letters are not.
    expect(match.cover.x).toBeCloseTo(66 - OVER.side * 10);
    expect(match.cover.x + match.cover.w).toBeCloseTo(86 + 15 + OVER.side * 10);
  });

  it('reaches as high and as low as the pieces it touches', () => {
    const raised: RawItem = { ...item('SECRET', 60 + 16 * 10, 707, 24), width: 80 };
    const l = lines({ ...item('Reference number', 60, 700, 20) }, raised);
    expect(l).toHaveLength(1);
    const [match] = findInLines(l, 'SECRET');
    // Its baseline is 7 above the line's, and its own letters are 24 high.
    expect(match.cover.y).toBeCloseTo(100 - 7 - OVER.top * 24);
    expect(match.cover.y + match.cover.h).toBeCloseTo(100 - 7 + OVER.bottom * 24);
    expect(match.cover.x).toBeCloseTo(60 + 16 * 10 - OVER.side * 24);
  });

  it('is as long as what is drawn, when the text is said to be shorter', () => {
    const [match] = findInLines(lines({ ...item('illWW', 60, 700), reach: 40 }), 'WW');
    expect(match.cover.x).toBeCloseTo(60 - OVER.side * 10);
    expect(match.cover.w).toBeCloseTo(40 + 2 * OVER.side * 10);
  });

  it('keeps its place after a letter that is longer in lower case', () => {
    const [match] = findInLines(lines(item('İİ secret', 60, 700)), 'SECRET');
    expect(match).toMatchObject({ start: 3, end: 9, text: 'secret' });
  });
});

describe('the words of a choice', () => {
  const options = [
    { value: '', label: 'Please select' },
    { value: 'PE', label: '' },
    { value: 'IE', label: 'Ireland' },
  ];
  const found = (answer: string | string[], query: string): string[] =>
    findInFields([formField({ name: 'country', type: 'combo', options })], { country: answer }, query).map(({ text }) => text);

  it('are those that the page shows for it: its label, or what it stands for where that is empty', () => {
    expect(found('IE', 'ireland')).toEqual(['Ireland']);
    expect(found(['IE', 'PE'], 'pe')).toEqual(['PE']);
    expect(found('IE', 'IE')).toEqual([]);
  });

  it('are none where nothing is chosen, whatever an option for that says to do', () => {
    expect(found('', 'select')).toEqual([]);
  });
});
