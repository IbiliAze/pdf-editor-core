////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { packed, textOf } from './recognised';
import { visibleWords } from './visible';
////////////////////////////////////////////////////////////////////////////////////////??

const line = (lean = 0) => {
  const words = ['the', 'heron', 'waits'].map((text, i) => ({ text, left: 40 + i * 50, right: 80 + i * 50 }));
  const places = packed([{ words, baseline: 60, top: 50, bottom: 63, size: 12, opens: true }]);
  const [page] = blankPages(1);
  return textOf({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex: 0 } }, { sure: 90, unsure: 0, runs: [{ turn: 0, lean, ...places }] }).lines[0];
};
const ALL = { x: 0, y: 0, w: 400, h: 300 };
const seen = (...args: Parameters<typeof visibleWords>) => visibleWords(...args).map(({ str }) => str);

describe('the words that somebody sees', () => {
  it('are all of them when nothing lies on the page', () => {
    expect(seen(line(), [], ALL)).toEqual(['the', 'heron', 'waits']);
  });

  it('are none that something lies over, or over a part of', () => {
    expect(seen(line(), [{ x: 85, y: 45, w: 50, h: 25 }], ALL)).toEqual(['the', 'waits']);
    expect(seen(line(), [{ x: 120, y: 45, w: 15, h: 25 }], ALL)).toEqual(['the', 'waits']);
    expect(seen(line(), [{ x: 0, y: 55, w: 400, h: 4 }], ALL)).toEqual([]);
  });

  it('are still those that a box was drawn beside, though it touches them', () => {
    expect(seen(line(), [{ x: 79.5, y: 45, w: 10, h: 25 }], ALL)).toEqual(['the', 'heron', 'waits']);
    expect(seen(line(), [{ x: 0, y: 60, w: 400, h: 30 }], ALL)).toEqual(['the', 'heron', 'waits']);
  });

  it('are none under what is round, which tells what it hides in thin bands', () => {
    // An ellipse that is hardly higher than the row, round the second word: each of its bands would only brush it.
    const bands = Array.from({ length: 12 }, (_, i) => {
      const nearest = Math.min(Math.abs(i / 6 - 1), Math.abs((i + 1) / 6 - 1));
      const half = 30 * Math.sqrt(1 - nearest * nearest);
      return { x: 110 - half, y: 50 + (i * 13) / 12, w: 2 * half, h: 13 / 12 };
    });
    expect(seen(line(), bands, ALL)).toEqual(['the', 'waits']);
    expect(seen(line(), [bands[5]], ALL)).toEqual(['the', 'heron', 'waits']);
    // Nor are they gone when something touches them from above, and something else from below.
    const brushed = [
      { x: 0, y: 30, w: 400, h: 22.5 },
      { x: 0, y: 59, w: 400, h: 30 },
    ];
    expect(seen(line(), brushed, ALL)).toEqual(['the', 'heron', 'waits']);
  });

  it('are told apart where the line leans, and where the box does', () => {
    // Twenty degrees down from the corner: the third word is far lower than the first.
    expect(seen(line(20), [{ x: 0, y: 0, w: 400, h: 90 }], ALL)).toEqual(['waits']);
    expect(seen(line(20), [{ x: 0, y: 45, w: 85, h: 20, angle: 20 }], ALL)).toEqual(['heron', 'waits']);
  });

  it('are none outside the part of the page that is shown', () => {
    expect(seen(line(), [], { x: 90, y: 0, w: 310, h: 300 })).toEqual(['heron', 'waits']);
    expect(seen(line(), [], { x: 0, y: 70, w: 400, h: 230 })).toEqual([]);
  });
});
