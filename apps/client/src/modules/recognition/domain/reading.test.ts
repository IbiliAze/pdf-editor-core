////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { MeasuredLine, SeenLine } from './picture';
import { mayBeUpsideDown, onPage, recognisedPage, sureOf, withoutOwnText, wordsIn } from './reading';
////////////////////////////////////////////////////////////////////////////////////////??

const [PAGE] = blankPages(1);
const HOLD = { turn: 0, lean: 0 };
const line = (words: [text: string, left: number, sure?: number][], baseline = 50, opens = true): MeasuredLine => ({
  words: words.map(([text, left, sure = 95]) => ({ text, left, right: left + 20, sure })),
  baseline,
  top: baseline - 8,
  bottom: baseline + 2,
  size: 11,
  opens,
});
const seen = (...sureness: number[]): SeenLine[] => [
  { turn: 0, baseline: 9, opens: true, words: sureness.map(sure => ({ text: 'x', left: 0, right: 5, top: 0, bottom: 9, sure })) },
];
const said = (lines: MeasuredLine[]): string[][] => lines.map(({ words }) => words.map(({ text }) => text));

it('brings a line from the picture to its page', () => {
  expect(onPage(line([['heron', 100, 80]], 200), { scale: 0.5, left: 7, top: -3 })).toEqual({
    words: [{ text: 'heron', left: 57, right: 67, sure: 80 }],
    baseline: 97,
    top: 93,
    bottom: 98,
    size: 5.5,
    opens: true,
  });
});

describe('the words that a page has as text already', () => {
  // Counted from the bottom left: 'stamped' lies over what is recognised at 50 from the top.
  const { lines: own } = wordsOn('p1', [['stamped', 100, 250]]);
  const LINES = [
    line([
      ['the', 40],
      ['stamped', 105],
      ['heron', 200],
    ]),
    line([['stamped', 105]], 80),
    line([['boat', 40]], 94, false),
  ];

  it('are left out where they lie, and only there', () => {
    expect(said(withoutOwnText(LINES, own, PAGE, HOLD))).toEqual([['the', 'heron'], ['stamped'], ['boat']]);
    expect(said(withoutOwnText(LINES, [], PAGE, HOLD))).toEqual(said(LINES));
  });

  it('take their line with them when nothing else is on it, and the next one opens the paragraph', () => {
    const left = withoutOwnText([line([['stamped', 105]]), line([['boat', 40]], 64, false)], own, PAGE, HOLD);
    expect(said(left)).toEqual([['boat']]);
    expect(left[0].opens).toBe(true);
  });

  it('are found on lines that run another way than the page is held', () => {
    // Held on its side, the page is 300 across, and what stood 50 from its top runs down it 250 from the left.
    const [turned] = blankPages(1, { width: 300, height: 400 }).map(page => ({ ...page, rotation: 90 as const }));
    const down = own.map(one => ({ ...one, angle: 90, top: one.top - 300 }));
    expect(said(withoutOwnText(LINES, down, turned, HOLD))).toEqual([['the', 'heron'], ['stamped'], ['boat']]);
  });
});

describe('a word that lies under other text of the page', () => {
  /** A line whose letters are `width` wide each, as the text of a file is read. */
  const drawn = (text: string, x: number, more: Partial<Line> = {}, width = 6): Line => {
    const [one] = wordsOn('p1', [[text, x, 250]]).lines;
    const edges = [...text].map((_, i) => [x + i * width, x + (i + 1) * width] as const);
    return { ...one, spans: [{ ...one.spans[0], edges }], ...more };
  };
  /** One over a picture of it: a letter is as wide as its word there. */
  const laidOver = (text: string, x: number): Line => {
    const one = drawn(text, x);
    return { ...one, spans: [{ ...one.spans[0], edges: [...text].map(() => [x, x + text.length * 6] as const) }] };
  };
  const wide = (text: string, left: number, width = text.length * 6): MeasuredLine => ({ ...line([]), words: [{ text, left, right: left + width, sure: 95 }] });
  const left = (word: MeasuredLine, ...own: Line[]): string[] => said(withoutOwnText([word], own, PAGE, HOLD)).flat();

  it('is kept when that says something else, as a large word across the page does', () => {
    // Slanted over the whole of it, so that every word has its middle in the box.
    const across = drawn('CONFIDENTIAL', 0, { angle: 315, x: -100, width: 400, top: 0, height: 400, fontHeight: 60 }, 34);
    const LETTER = ['Kowalski', 'wrote', 'a', 'about'].map((text, i) => wide(text, 40 + i * 70));
    for (const word of LETTER) expect(left(word, across)).toEqual([word.words[0].text]);
    // And when only its size is another.
    const large = drawn('a', 40, { fontHeight: 60 }, 60);
    expect(left(wide('a', 45), large)).toEqual(['a']);
    expect(left(wide('Kowalski', 100), drawn('RECEIVED', 100))).toEqual(['Kowalski']);
  });

  it('is left out when that says the same, as one word of its line, or nearly so', () => {
    const own = drawn('Received 12 March', 100);
    expect(left(wide('Received', 100.8), own)).toEqual([]);
    expect(left(wide('12', 153.5), own)).toEqual([]);
    expect(left(wide('Rcceivcd', 100), own)).toEqual([]);
    expect(left(wide('RECEIVED12', 100, 66), own)).toEqual([]);
    expect(left(wide('Zazolc', 100), drawn('Zażółć', 100))).toEqual([]);
    // The same word, and not in the same place.
    expect(left(wide('March', 100), own)).toEqual(['March']);
  });

  it('is kept when a number is another, or when the other text was read off a picture too and differs', () => {
    expect(left(wide('7946', 100), drawn('7940', 100))).toEqual(['7946']);
    expect(left(wide('Kowalski', 100), laidOver('Kowalskl', 100))).toEqual(['Kowalski']);
    expect(left(wide('Kowalski', 100), laidOver('Kowalski', 100))).toEqual([]);
  });
});

describe('how sure it is of a page', () => {
  it('is said on average, with the number of words that are more likely wrong than right', () => {
    const page = recognisedPage([
      {
        ...HOLD,
        lines: [
          line([
            ['the', 40, 96],
            ['hcron', 80, 40],
            ['boat', 120, 95],
          ]),
        ],
      },
    ]);
    expect(page).toMatchObject({ sure: 77, unsure: 1, runs: [{ turn: 0, lean: 0, text: 'the hcron boat' }] });
    expect(wordsIn(page)).toBe(3);
  });

  it('is nothing where there are no words', () => {
    const page = recognisedPage([{ ...HOLD, lines: [] }]);
    expect(page).toEqual({ sure: 0, unsure: 0, runs: [] });
    expect(wordsIn(page)).toBe(0);
  });

  it('tells a page that may be upside down', () => {
    expect(mayBeUpsideDown(seen(20, 35, 60))).toBe(true);
    expect(mayBeUpsideDown(seen(95, 35, 90))).toBe(false);
    expect(mayBeUpsideDown([])).toBe(false);
    expect(sureOf(seen(95, 69, 70))).toBe(2);
  });
});
