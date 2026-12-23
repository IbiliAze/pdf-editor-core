////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line, PageText } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cornersOf, strokeOf, textUnder, wordsIn } from './lineMarks';
////////////////////////////////////////////////////////////////////////////////////////??

/** A row of letters that are ten points wide each, on a baseline, in the page as its words see it. */
const row = (text: string, x: number, baseline: number, more: Partial<Line> = {}): Line =>
  ({
    text,
    spans: [{ str: text, x, width: text.length * 10 }],
    x,
    width: text.length * 10,
    top: baseline - 18,
    height: 25,
    baseline,
    fontHeight: 20,
    angle: 0,
    ...more,
  }) as unknown as Line;
const page = (...lines: Line[]): PageText => ({ lines }) as unknown as PageText;
const round = (value: unknown): unknown => JSON.parse(JSON.stringify(value), (_, one) => (typeof one === 'number' ? Math.round(one * 100) / 100 : one));

describe('the words that a drag takes in', () => {
  const text = page(row('one two', 100, 60), row('three', 100, 90));

  it('are marked from their first letter to their last, as high as their row', () => {
    expect(round(wordsIn(text, { x: 128, y: 44, w: 100, h: 18 }))).toEqual({ rects: [{ x: 140, y: 42, w: 30, h: 23 }], turn: 0, isText: true });
  });

  it('are found with a drag along the row that is hardly high', () => {
    expect(wordsIn(text, { x: 95, y: 55, w: 100, h: 0 }).rects).toHaveLength(1);
  });

  it('are those of each row that is taken in for the most part', () => {
    expect(wordsIn(text, { x: 90, y: 45, w: 200, h: 48 }).rects).toHaveLength(2);
    expect(wordsIn(text, { x: 90, y: 45, w: 200, h: 32 }).rects).toHaveLength(1);
  });

  it('are none between words, beside them, and on a page without any: then it is the drag itself', () => {
    for (const [on, dragged] of [
      [text, { x: 131, y: 44, w: 8, h: 18 }],
      [text, { x: 300, y: 44, w: 50, h: 18 }],
      [text, { x: 100, y: 200, w: 50, h: 18 }],
      [undefined, { x: 100, y: 44, w: 50, h: 18 }],
    ] as const)
      expect(wordsIn(on, dragged)).toEqual({ rects: [dragged], turn: 0, isText: false });
  });

  it('go by the edges of the letters where they are known', () => {
    const uneven = page(
      row('ab', 100, 60, {
        spans: [
          {
            str: 'ab',
            x: 100,
            width: 20,
            edges: [
              [100, 118],
              [118, 120],
            ],
          },
        ] as never,
      }),
    );
    expect(round(wordsIn(uneven, { x: 112, y: 44, w: 50, h: 18 }).rects)).toEqual([{ x: 118, y: 42, w: 2, h: 23 }]);
  });

  it('may stand on their side, or on their head, and not askew', () => {
    // Read from the head of the page down: along x' = y, and the rows go from the right to the left.
    const down = page(row('down', 50, -200, { angle: 90, top: -218 }));
    const found = wordsIn(down, { x: 190, y: 40, w: 30, h: 100 });
    expect(found.turn).toBe(90);
    expect(round(found.rects)).toEqual([{ x: 195, y: 50, w: 23, h: 40 }]);
    expect(wordsIn(page(row('back', -140, -60, { angle: -180, top: -78 })), { x: 90, y: 50, w: 60, h: 40 })).toMatchObject({ turn: 180, isText: true });
    expect(wordsIn(page(row('askew', 100, 60, { angle: 12 })), { x: 90, y: 44, w: 100, h: 18 }).isText).toBe(false);
  });

  it('are the ones that most of them stand like, when they stand both ways', () => {
    const both = page(row('one', 100, 60), row('two', 100, 90), row('down', 40, -160, { angle: 90, top: -178 }));
    expect(wordsIn(both, { x: 90, y: 30, w: 100, h: 80 })).toMatchObject({ turn: 0, rects: [{}, {}] });
  });
});

describe('the line itself', () => {
  const box = { x: 100, y: 40, w: 60, h: 20 };

  it('is under the words or through them, and thicker for larger ones', () => {
    expect(round(strokeOf(box, 'underline'))).toEqual({ from: { x: 100, y: 57.6 }, to: { x: 160, y: 57.6 }, width: 1.2 });
    expect(round(strokeOf(box, 'strikeout'))).toMatchObject({ from: { x: 100, y: 51.2 }, to: { x: 160, y: 51.2 } });
    expect(strokeOf({ ...box, h: 5 }, 'underline').width).toBe(0.6);
  });

  it('goes by the way the words are turned', () => {
    expect(cornersOf(box, 90)[0]).toEqual({ x: 160, y: 40 });
    // The foot of words that read downwards is to the left.
    expect(round(strokeOf({ x: 100, y: 40, w: 20, h: 60 }, 'underline', 90))).toMatchObject({ from: { x: 102.4, y: 40 }, to: { x: 102.4, y: 100 } });
    expect(round(strokeOf(box, 'underline', 180))).toMatchObject({ from: { x: 160, y: 42.4 }, to: { x: 100, y: 42.4 } });
  });
});

describe('the words under a mark', () => {
  const text = page(row('one two', 100, 60), row('three', 100, 90), row('askew', 100, 60, { angle: 30 }));

  it('are what it lies on, row by row', () => {
    expect(
      textUnder(text, [
        { x: 138, y: 42, w: 40, h: 23 },
        { x: 100, y: 72, w: 60, h: 23 },
      ]),
    ).toBe('two three');
    expect(textUnder(text, [{ x: 100, y: 200, w: 60, h: 23 }])).toBe('');
    expect(textUnder(undefined, [{ x: 100, y: 42, w: 60, h: 23 }])).toBe('');
  });

  it('are cut where there are very many', () => {
    const words = textUnder(page(row('x'.repeat(500), 0, 60)), [{ x: 0, y: 42, w: 5000, h: 23 }]);
    expect(words).toHaveLength(301);
    expect(words.endsWith('…')).toBe(true);
  });
});
