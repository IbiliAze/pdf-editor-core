//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { withLetterEdges, type PlacedGlyph } from './letterEdges';
import type { RawItem } from './rawText';
////////////////////////////////////////////////////////////////////////////////////////??

const piece = (str: string, over: Partial<RawItem> = {}): RawItem => ({
  str,
  transform: [10, 0, 0, 10, 100, 500],
  width: str.length * 10,
  fontHeight: 10,
  ascent: 0.8,
  descent: 0.2,
  fontName: 'f1',
  realName: 'Arial',
  font: { family: 'Arimo', bold: false, italic: false },
  hasEOL: false,
  ...over,
});

/** Glyphs of ten units each, side by side from x = 100. */
const drawn = (letters: readonly string[], y = 500, x = 100): PlacedGlyph[] =>
  letters.map((text, i) => ({ text, from: [x + i * 10, y], to: [x + (i + 1) * 10, y] }));

const edgesOf = (item: RawItem, glyphs: PlacedGlyph[]) => withLetterEdges([item], glyphs)[0].edges;

describe('matching the letters of a text with the glyphs that are drawn', () => {
  it('gives every letter the edges of its glyph', () => {
    expect(edgesOf(piece('abc'), drawn(['a', 'b', 'c']))).toEqual([
      [0, 10],
      [10, 20],
      [20, 30],
    ]);
  });

  it('lets the letters of a ligature share its glyph', () => {
    expect(edgesOf(piece('fix', { width: 20 }), drawn(['\uFB01', 'x']))).toEqual([
      [0, 10],
      [0, 10],
      [10, 20],
    ]);
  });

  it('passes over what is not seen, such as a soft hyphen', () => {
    expect(edgesOf(piece('ab', { width: 30 }), drawn(['a', '\u00AD', 'b']))).toEqual([
      [0, 10],
      [20, 30],
    ]);
  });

  it('stretches a gap from the letter before it to the one after, and to the ends', () => {
    expect(edgesOf(piece(' a b ', { width: 50 }), [...drawn(['a'], 500, 110), ...drawn(['b'], 500, 130)])).toEqual([
      [0, 10],
      [10, 20],
      [20, 30],
      [30, 40],
      [40, 50],
    ]);
  });

  it('reads text that runs from right to left backwards', () => {
    // As it is said: alef, bet, gimel. As it is drawn, from the left: gimel, bet, alef.
    expect(edgesOf(piece('אבג'), drawn(['ג', 'ב', 'א']))).toEqual([
      [20, 30],
      [10, 20],
      [0, 10],
    ]);
  });

  it('takes the glyphs that lie where the text does, among others that say the same', () => {
    const elsewhere = drawn(['a', 'b'], 300);
    expect(edgesOf(piece('ab'), [...elsewhere, ...drawn(['a', 'b'])])).toEqual([
      [0, 10],
      [10, 20],
    ]);
    expect(edgesOf(piece('ab'), elsewhere)).toBeUndefined();
  });

  it('does not take the narrow letter of the piece before for its own first one', () => {
    // As an l is: narrower than what a piece may lie beside its glyphs. The piece before did not agree, so nothing says
    // that its glyphs are gone.
    const narrow = (from: number): PlacedGlyph => ({ text: 'l', from: [100 + from, 500], to: [102.2 + from, 500] });
    const edges = withLetterEdges(
      [piece('xl', { width: 12.2, transform: [10, 0, 0, 10, 87.8, 500] }), piece('ll', { width: 4.4 })],
      [{ text: 'y', from: [87.8, 500], to: [97.8, 500] }, narrow(-2.2), narrow(0), narrow(2.2)],
    )[1].edges!;
    expect(edges[0][0]).toBeCloseTo(0, 5);
    expect(edges[1][1]).toBeCloseTo(4.4, 5);
  });

  it('takes glyphs that lie a little beside the piece when there are no better ones', () => {
    expect(edgesOf(piece('ab'), drawn(['a', 'b'], 500, 98))).toEqual([
      [-2, 8],
      [8, 18],
    ]);
  });

  it('gives no edges when the letters do not agree one by one', () => {
    expect(edgesOf(piece('abc'), drawn(['a', 'x', 'c']))).toBeUndefined();
    expect(edgesOf(piece('abc'), drawn(['a', 'b']))).toBeUndefined();
    expect(edgesOf(piece('ab', { transform: [0, 0, 0, 0, 100, 500] }), drawn(['a', 'b']))).toBeUndefined();
    expect(edgesOf(piece('ab'), [])).toBeUndefined();
  });

  it('goes by the glyphs where pdf.js makes a piece too short, as it does with an accent in the glyph of its letter', () => {
    // It counts the é as nothing wide.
    expect(edgesOf(piece('e\u0301lan', { width: 30 }), drawn(['e\u0301', 'l', 'a', 'n']))?.at(-1)).toEqual([30, 40]);
  });

  it('tells how far a piece without edges reaches at the most: over all that is drawn right behind it', () => {
    const [item] = withLetterEdges([piece('abx', { width: 20 })], [...drawn(['a', 'b', 'c', 'd']), ...drawn(['e'], 500, 190)]);
    expect(item.edges).toBeUndefined();
    expect(item.reach).toBe(40);
    expect(withLetterEdges([piece('ab', { width: 20 })], [])[0].reach).toBe(20);
  });

  it('tries a piece only where it could begin, so that one without a match does not go through the whole page', () => {
    let looked = 0;
    const glyphs = Array.from({ length: 1000 }, (_, i): PlacedGlyph => {
      const [{ text, ...place }] = drawn([String.fromCharCode(97 + (i % 26))], i);
      return {
        ...place,
        get text() {
          looked += 1;
          return text;
        },
      };
    });
    withLetterEdges([], glyphs);
    const once = looked;
    withLetterEdges(
      Array.from({ length: 100 }, () => piece('שלום')),
      glyphs,
    );
    expect(looked).toBe(2 * once);
  });
});

describe('the letters on a layer that is off', () => {
  const off = (glyphs: PlacedGlyph[]): PlacedGlyph[] => glyphs.map(glyph => ({ ...glyph, isOff: true }));
  const offOf = (item: RawItem, glyphs: PlacedGlyph[]) => withLetterEdges([item], glyphs)[0].off;

  it('are told one by one, because pdf.js makes one piece of what is on several', () => {
    expect(offOf(piece('ab cd'), [...drawn(['a', 'b']), ...off(drawn(['c', 'd'], 500, 130))])).toEqual([false, false, false, true, true]);
    expect(offOf(piece('ab'), drawn(['a', 'b']))).toBeUndefined();
  });

  it('are those of the piece itself, when the same words stand in the same place on a layer that is on', () => {
    const both = withLetterEdges([piece('ab'), piece('ab')], [...off(drawn(['a', 'b'])), ...drawn(['a', 'b'])]);
    expect(both.map(item => item.off)).toEqual([[true, true], undefined]);
  });

  it('are all of a piece whose letters do not agree, when any glyph along it is off', () => {
    expect(offOf(piece('abc'), [...drawn(['a']), ...off(drawn(['x'], 500, 110))])).toEqual([true, true, true]);
    // Behind its end, in front of it, and on another line.
    for (const elsewhere of [drawn(['x'], 500, 130), drawn(['x'], 500, 90), drawn(['x'], 480, 110)])
      expect(offOf(piece('abc'), [...drawn(['a']), ...off(elsewhere)])).toBeUndefined();
  });

  it('are told of words that lie over the picture of a scan as well', () => {
    const [item] = withLetterEdges(
      [piece('ab')],
      drawn(['a', 'b']).map(glyph => ({ ...glyph, unseen: true, isOff: true })),
    );
    expect(item).toMatchObject({ off: [true, true], words: [{ at: 0 }] });
  });
});
