////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { coversOf, isUnder, pagesSaid, type Finding } from './finding';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const finding = (pageId: string, ...covers: Rect[]): Finding => ({
  id: `${pageId}${covers.length}`,
  kind: 'email',
  pageId,
  words: 'jane@example.com',
  parts: covers.map((cover, i) => ({ pageId, lineId: `l${i}`, start: 0, end: 1, rect: cover, cover, angle: 0, text: '' })),
});

describe('what is covered', () => {
  it('is every part of what was found, and each place once', () => {
    const covers = coversOf([
      finding('p1', box(10, 10, 50, 12), box(10, 30, 20, 12)),
      finding('p1', box(12, 11, 20, 10)),
      finding('p1', box(10, 10, 50, 12)),
      finding('p2', box(12, 11, 20, 10)),
    ]);
    expect(covers).toEqual([
      { pageId: 'p1', rect: box(10, 10, 50, 12) },
      { pageId: 'p1', rect: box(10, 30, 20, 12) },
      { pageId: 'p2', rect: box(12, 11, 20, 10) },
    ]);
  });

  it('keeps two that only lie over each other in part', () => {
    expect(coversOf([finding('p1', box(10, 10, 50, 12)), finding('p1', box(40, 10, 50, 12))])).toHaveLength(2);
  });
});

describe('what is under a redaction already', () => {
  const found = finding('p1', box(10, 10, 50, 12), box(10, 30, 20, 12));

  it('is only what lies under one with all its parts', () => {
    expect(isUnder(found, [])).toBe(false);
    expect(isUnder(found, [box(10, 10, 50, 12)])).toBe(false);
    expect(isUnder(found, [box(10, 10, 49, 12), box(0, 25, 100, 20)])).toBe(false);
    expect(isUnder(found, [box(10, 10, 50, 12), box(0, 25, 100, 20)])).toBe(true);
    expect(isUnder(found, [box(10.2, 10.2, 49.6, 11.6), box(0, 25, 100, 20)])).toBe(true);
  });
});

describe('the numbers of pages', () => {
  it.each([
    [[3], '3'],
    [[3, 7], '3 and 7'],
    [[3, 4], '3 and 4'],
    [[1, 2, 3], '1 to 3'],
    [[3, 5, 6, 7, 8, 12], '3, 5 to 8 and 12'],
    [[], ''],
  ])('%j are said as "%s"', (numbers, said) => expect(pagesSaid(numbers)).toBe(said));
});
