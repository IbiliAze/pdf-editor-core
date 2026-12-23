//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { withLetterEdges, type PlacedGlyph } from './letterEdges';
import { projectLines } from './lines';
import type { RawItem } from './rawText';
////////////////////////////////////////////////////////////////////////////////////////??

const VIEWPORT = { transform: [1, 0, 0, -1, 0, 800] };

/** A piece as pdf.js tells it: level, and as high as its first letter. */
const piece = (str: string, x = 100, y = 500): RawItem => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * 10,
  fontHeight: 10,
  ascent: 0.8,
  descent: 0.2,
  fontName: 'f1',
  realName: 'Arial',
  font: { family: 'Arimo', bold: false, italic: false },
  hasEOL: false,
});

/** Letters of ten units each. Every word is level, and as high as it is told to be. */
const laid = (text: string, heights: readonly number[], { x = 100, unseen = true } = {}): PlacedGlyph[] => {
  let word = 0;
  return [...text].map((letter, i) => {
    if (letter === ' ') word += 1;
    const y = heights[word];
    return { text: letter, from: [x + i * 10, y], to: [x + (i + 1) * 10, y], ...(unseen && { unseen: true as const }) };
  });
};

/** The middle of a word that is five letters long, `at` letters along, on a line that climbs. */
const climbing = (slope: number, ...at: number[]): number[] => at.map(i => 500 + (i * 10 + 25) * slope);

describe('words that are in a file and not drawn', () => {
  it('are each as high as they were laid', () => {
    const [item] = withLetterEdges([piece('heron grebe egret')], laid('heron grebe egret', [500, 501, 500]));
    expect(item.transform.slice(0, 2)).toEqual([10, 0]);
    const [line] = projectLines([item], VIEWPORT, 'p');
    expect(line.text).toBe('heron grebe egret');
    expect(line.spans.map(({ str }) => str)).toEqual(['heron ', 'grebe ', 'egret']);
    const [first, second, third] = line.spans;
    expect(first.extent.top - second.extent.top).toBeCloseTo(1, 5);
    expect(third.extent.bottom - second.extent.bottom).toBeCloseTo(1, 5);
    expect([first.x, first.width]).toEqual([100, 50].map(value => expect.closeTo(value, 5)));
  });

  it('have the lean of their page, the pieces of one word too', () => {
    const slope = 0.05;
    const heights = climbing(slope, 0, 6, 12, 18);
    const glyphs = laid('heron grebe egret stork', heights);
    const items = withLetterEdges([piece('heron grebe egret', 100, heights[0]), piece('stork', 280, heights[3])], glyphs);
    const lines = projectLines(items, VIEWPORT, 'p');
    expect(lines.map(({ text }) => text)).toEqual(['heron grebe egret stork']);
    expect(lines[0].angle).toBeCloseTo((-Math.atan(slope) * 180) / Math.PI, 3);
    // On one line now, all of them.
    const [{ extent }, ...others] = lines[0].spans;
    for (const other of others) expect(other.extent.top).toBeCloseTo(extent.top, 5);
  });

  it('go by most of the steps where some are out of line, as those of words with tails are', () => {
    const heights = [500, 500.9, 499.8, 500.1, 500.8, 500];
    const text = 'heron grebe egret stork eider goose';
    const [line] = projectLines(withLetterEdges([piece(text)], laid(text, heights)), VIEWPORT, 'p');
    expect(Math.abs(line.angle)).toBeLessThan(0.8);
    expect(line.spans).toHaveLength(6);
  });

  it('are not taken to climb from one line to the next, or to the next column', () => {
    const glyphs = [...laid('incomprehensible', [500]), ...laid('of', [488]), ...laid('heron', [492], { x: 400 })];
    const items = withLetterEdges([piece('incomprehensible'), piece('of', 100, 488), piece('heron', 400, 492)], glyphs);
    expect(items.map(({ transform }) => transform.slice(0, 2))).toEqual([
      [10, 0],
      [10, 0],
      [10, 0],
    ]);
  });

  it('are each one box, because the picture has its letters elsewhere', () => {
    const [item] = withLetterEdges([piece(' ab cd ')], laid(' ab cd ', [500, 500, 500, 500]));
    expect(item.edges).toEqual(
      [
        [0, 10],
        [10, 30],
        [10, 30],
        [30, 40],
        [40, 60],
        [40, 60],
        [60, 70],
      ].map(edges => edges.map(value => expect.closeTo(value, 5))),
    );
    // What stands before the first word is with it, and none of the text is lost.
    expect(projectLines([item], VIEWPORT, 'p')[0].spans.map(({ str }) => str)).toEqual([' ab ', 'cd ']);
  });

  it('are found from right to left too', () => {
    const [item] = withLetterEdges([piece('אב גד')], laid('דג בא', [500, 500]));
    expect(item.edges).toEqual(
      [
        [30, 50],
        [30, 50],
        [20, 30],
        [0, 20],
        [0, 20],
      ].map(edges => edges.map(value => expect.closeTo(value, 5))),
    );
  });

  it('and text that is drawn is left as it is', () => {
    const [item] = withLetterEdges([piece('heron grebe')], laid('heron grebe', [500, 501], { unseen: false }));
    expect(item.words).toBeUndefined();
    expect(item.transform).toEqual([10, 0, 0, 10, 100, 500]);
    expect(projectLines([item], VIEWPORT, 'p')[0].spans).toHaveLength(1);
    // A letter that is drawn that far off is no letter of this piece.
    expect(withLetterEdges([piece('heron grebe')], laid('heron grebe', [500, 504], { unseen: false }))[0].edges).toBeUndefined();
  });
});
