////////////////////////////////////////////////////////////////////////////////////??TEST
import { greyPictureOf, inkOn, type Ink, type Sheet } from '../../../test/scans';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { measured } from './measure';
import type { MeasuredLine, Picture, SeenLine, SeenWord } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

/** Points of the picture to one of the sheet, as when it is read. */
const FINE = 250 / 72;

type Box = Pick<SeenWord, 'left' | 'right'>;

/** A line that was read off a sheet, with boxes that the engine got wrong the way `wrong` says, in points of the sheet. */
const lineOf = (words: readonly Ink[], wrong: (box: Box, i: number) => Partial<Box> = box => box): SeenLine => ({
  turn: 0,
  opens: true,
  baseline: words[0].baseline * FINE,
  words: words.map(({ text, left, right, top, bottom }, i) => {
    const box = { left, right, ...wrong({ left, right }, i) };
    return { text, left: box.left * FINE, right: box.right * FINE, top: top * FINE, bottom: bottom * FINE, sure: 90 };
  }),
});

const onSheet = ({ words }: MeasuredLine) => words.map(({ text, left, right }) => ({ text, left: left / FINE, right: right / FINE }));
const spoilt = (picture: Picture, change: (grey: number, x: number, y: number) => number): Picture => ({
  ...picture,
  grey: picture.grey.map((grey, i) => change(grey, (i % picture.width) / FINE, Math.floor(i / picture.width) / FINE)),
});

/** Every word ends where its ink does, to a third of a point, and none of its ink is outside. */
const expectOnInk = (found: ReturnType<typeof onSheet>, ink: readonly Ink[]): void => {
  expect(found.map(({ text }) => text)).toEqual(ink.map(({ text }) => text));
  found.forEach(({ left, right }, i) => {
    expect(Math.abs(left - ink[i].left)).toBeLessThan(0.34);
    expect(Math.abs(right - ink[i].right)).toBeLessThan(0.34);
  });
};

const SHEET: Sheet = { lines: [['Pay the heron Kowalski forty pounds', 40, 100]] };
const [INK] = inkOn(SHEET);
const PICTURE = greyPictureOf(SHEET, FINE);
const find = (wrong?: Parameters<typeof lineOf>[1], picture = PICTURE) => onSheet(measured(picture, lineOf(INK, wrong)));

describe('where the words of a line are', () => {
  it('is where the engine says, when that is right', () => {
    expectOnInk(find(), INK);
  });

  it('is where their ink is, when a box cuts through the letters at its ends', () => {
    expectOnInk(
      find(({ left, right }) => ({ left: left + 2, right: right - 3 })),
      INK,
    );
  });

  it('takes in letters that are in no box', () => {
    // Three letters and more of one name.
    expectOnInk(
      find((box, i) => (i === 3 ? { right: box.right - 22 } : box)),
      INK,
    );
  });

  it('takes a letter back that the box beside it has', () => {
    const found = find((box, i) => (i === 3 ? { left: box.left + 9 } : i === 2 ? { right: box.right + 11 } : box));
    // Both cover it now: whichever of the two is removed, the letter goes.
    expect(found[3].left).toBeLessThan(INK[3].left + 0.34);
    expect(found[3].right).toBeGreaterThan(INK[3].right - 0.34);
  });

  it('leaves a letter with the word that has more of it, though the box beside it reaches in', () => {
    const [, the, heron] = find((box, i) => (i === 1 ? { right: INK[2].left + 1.5 } : box));
    expect(the.right).toBeLessThan(INK[2].left + 2);
    expect(Math.abs(heron.left - INK[2].left)).toBeLessThan(0.34);
  });

  it('takes in a letter that stands apart and is in no box, for the word that it is nearer to', () => {
    // Six points between the words, and the pound sign four and a half from its number.
    const sheet: Sheet = {
      lines: [
        ['Pay', 40, 100],
        ['the', 66, 100],
        ['£', 90, 100],
        ['250', 101, 100],
        ['now', 127, 100],
      ],
    };
    const [pay, the, sign, number, now] = inkOn(sheet).flat();
    const found = onSheet(measured(greyPictureOf(sheet, FINE), lineOf([pay, the, number, now])));
    expect(number.left - sign.right).toBeGreaterThan(3.5);
    expect(sign.left - the.right).toBeGreaterThan(number.left - sign.right);
    expectOnInk(found, [pay, the, { ...number, left: sign.left }, now]);
  });

  it('stays as wide as the box where that has more than ink, up to the next word', () => {
    const [first, second] = find((box, i) => (i === 0 ? { left: box.left - 4, right: box.right + 30 } : box));
    expect(first.left).toBeCloseTo(INK[0].left - 4, 1);
    expect(first.right).toBeLessThanOrEqual(second.left);
  });

  it('is told of light words on a dark ground', () => {
    const light = spoilt(PICTURE, grey => 255 - grey);
    expectOnInk(
      find(({ left, right }) => ({ left: left + 2, right: right - 2 }), light),
      INK,
    );
  });

  it('is told when the words are underlined, and when they stand in a frame', () => {
    const ruled = spoilt(PICTURE, (grey, _, y) => (Math.abs(y - 101.5) < 0.4 ? 20 : grey));
    expectOnInk(
      find(({ left, right }) => ({ left: left + 2, right: right - 2 }), ruled),
      INK,
    );
  });

  it('takes no notice of dust', () => {
    // Beside the last word, and near enough to be a letter of it.
    const dusty = spoilt(PICTURE, (grey, x, y) => (Math.abs(x - INK[5].right - 1) < 0.2 && Math.abs(y - 96) < 0.2 ? 20 : grey));
    expectOnInk(find(undefined, dusty), INK);
  });

  it('is the box where the ink is too faint to be told', () => {
    const blank = spoilt(PICTURE, () => 240);
    expectOnInk(find(undefined, blank), INK);
  });
});

describe('a word that the engine parted', () => {
  const read = (line: string, parts: string[]) => {
    const sheet: Sheet = { lines: [[line, 40, 100]] };
    const [ink] = inkOn(sheet);
    const [whole] = inkOn({ lines: [[line, 40, 100]] });
    // Each part gets its share of the letters of the word that it is in.
    let at = 0;
    const words = parts.map((text, i): Ink => {
      const from = line.indexOf(text, at);
      at = from + text.length;
      const before = inkOn({ lines: [[line.slice(0, from) + 'x', 40, 100]] })[0].at(-1)!;
      const upTo = inkOn({ lines: [[line.slice(0, at), 40, 100]] })[0].at(-1)!;
      return { ...(ink[i] ?? whole.at(-1)!), text, left: before.left, right: upTo.right };
    });
    return onSheet(measured(greyPictureOf(sheet, FINE), lineOf(words))).map(({ text }) => text);
  };

  it('is one again when it is an address or a number', () => {
    expect(read('Write to jane.doe@example.com today', ['Write', 'to', 'jane.doe@', 'example.com', 'today'])).toEqual([
      'Write',
      'to',
      'jane.doe@example.com',
      'today',
    ]);
    expect(read('Pay 1,250.75 now', ['Pay', '1,250', '.75', 'now'])).toEqual(['Pay', '1,250.75', 'now']);
  });

  it('stays two words where there is a gap between them, or a new sentence', () => {
    expect(read('Room 12 34 is free', ['Room', '12', '34', 'is', 'free'])).toEqual(['Room', '12', '34', 'is', 'free']);
    expect(read('It ended.Then it began', ['It', 'ended.', 'Then', 'it', 'began'])).toEqual(['It', 'ended.', 'Then', 'it', 'began']);
  });

  it('is as sure as the less sure of its parts', () => {
    const sheet: Sheet = { lines: [['a@b', 40, 100]] };
    const [[{ left, right, ...ink }]] = inkOn(sheet);
    const middle = (left + right) / 2;
    const line = lineOf([
      { ...ink, text: 'a@', left, right: middle + 2 },
      { ...ink, text: 'b', left: middle + 3, right },
    ]);
    line.words[1].sure = 40;
    expect(measured(greyPictureOf(sheet, FINE), line).words).toMatchObject([{ text: 'a@b', sure: 40 }]);
  });
});

describe('the size of a line', () => {
  it('comes from how high its letters stand', () => {
    for (const size of [8, 12, 30]) {
      const sheet: Sheet = { lines: [['Pay the heron now', 40, 100, size]] };
      expect(measured(greyPictureOf(sheet, FINE), lineOf(inkOn(sheet)[0])).size / FINE / size).toBeCloseTo(1, 1);
    }
  });

  it('comes from its box when it has no letters', () => {
    const sheet: Sheet = { lines: [['--', 40, 100]] };
    const { size, top, bottom, words } = measured(greyPictureOf(sheet, FINE), lineOf(inkOn(sheet)[0]));
    expect(size).toBeCloseTo(bottom - top, 5);
    expect(words).toHaveLength(1);
  });
});
