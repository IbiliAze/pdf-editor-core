////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec, Line, Span } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { seenOfLine, seenOfWords, type Covering } from './seen';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT: FontSpec = { family: 'Arimo', bold: false, italic: false };
const PAGE = { x: 0, y: 0, w: 400, h: 300 };

/** A row of letters, each 10 wide, at 100 by 100. */
const line = (str: string, more: Partial<Line> = {}, isCertain = true): Line => {
  const span: Span = {
    str,
    x: 100,
    width: str.length * 10,
    pdfX: 0,
    pdfY: 0,
    fontName: 'f',
    ...(isCertain && { edges: [...str].map((_, i) => [100 + i * 10, 110 + i * 10] as const) }),
    extent: { right: 100 + str.length * 10 + (isCertain ? 0 : 15), top: 88, bottom: 104.4 },
  };
  return {
    id: 'l',
    pageId: 'p1',
    text: str,
    spans: [span],
    x: 100,
    width: span.width,
    top: 88,
    height: 16.4,
    baseline: 100,
    fontHeight: 12,
    angle: 0,
    font: FONT,
    fontName: 'f',
    pdfX: 0,
    pdfBaseline: 0,
    pdfAngle: 0,
    ...more,
  };
};
const under = (...areas: Covering['areas']): Covering => ({ areas, window: PAGE });
const said = (one: Line, covering: Covering): string[] => seenOfLine(one, covering).map(({ text }) => text);

describe('what can be seen of a line', () => {
  it('is its words, each where it stands', () => {
    expect(seenOfLine(line('ab cd'), under())).toMatchObject([
      { text: 'ab', x: 100, width: 20, spaced: false, baseline: 100, size: 12, angle: 0 },
      { text: 'cd', x: 130, width: 20, spaced: true },
    ]);
  });

  it('keeps two words apart that nearly touch, when the space between them is at the end of the piece before', () => {
    const [
      {
        spans: [first],
      },
      {
        spans: [second],
      },
    ] = [line('hello '), line('world')];
    const close = { ...second, x: 151, edges: [...'world'].map((_, i) => [151 + i * 10, 161 + i * 10] as const), extent: { ...second.extent, right: 201 } };
    const both = { ...line('hello world'), spans: [first, close] };
    expect(seenOfLine(both, under()).map(({ text, spaced }) => [text, spaced])).toEqual([
      ['hello', false],
      ['world', true],
    ]);
  });

  it('is what is left beside something that covers it, cut at the letter', () => {
    expect(said(line('abcdef'), under({ x: 120, y: 80, w: 20, h: 30 }))).toEqual(['ab', 'ef']);
  });

  it('is not a letter that is covered in part, and is one that is only brushed', () => {
    expect(said(line('abcdef'), under({ x: 124, y: 80, w: 12, h: 30 }))).toEqual(['ab', 'ef']);
    expect(said(line('abcdef'), under({ x: 119.5, y: 80, w: 20.8, h: 30 }))).toEqual(['ab', 'ef']);
  });

  it('is not what is on a layer that is off, cut at the letter where they are known', () => {
    const on = (str: string, off: boolean[], isCertain = true): Line => {
      const one = line(str, {}, isCertain);
      return { ...one, spans: one.spans.map(span => ({ ...span, off })) };
    };
    const [yes, no] = [true, false];
    expect(seenOfLine(on('ab cd ef', [no, no, no, yes, yes, no, no, no]), under())).toMatchObject([
      { text: 'ab', spaced: false },
      { text: 'ef', spaced: true },
    ]);
    expect(said(on('abcd', [no, yes, yes, no]), under())).toEqual(['a', 'd']);
    expect(said(on('ab cd', [no, no, no, yes, yes], false), under())).toEqual([]);
    expect(said(on('ab', [no, no], false), under())).toEqual(['ab']);
  });

  it('is all of it when what covers is over or under its row', () => {
    expect(said(line('ab'), under({ x: 0, y: 60, w: 400, h: 31 }, { x: 0, y: 101, w: 400, h: 30 }))).toEqual(['ab']);
  });

  it('is nothing under what is round, which tells what it hides in thin bands', () => {
    // An ellipse from 60 to 200 across and 90 to 104 down, in twelve of them, each of which would only brush the row.
    const bands = Array.from({ length: 12 }, (_, i) => {
      const nearest = Math.min(Math.abs(i / 6 - 1), Math.abs((i + 1) / 6 - 1));
      const half = 70 * Math.sqrt(1 - nearest * nearest);
      return { x: 130 - half, y: 90 + (i * 14) / 12, w: 2 * half, h: 14 / 12 };
    });
    expect(said(line('abcdef'), under(...bands))).toEqual([]);
    expect(said(line('abcdef'), under(bands[5]))).toEqual(['abcdef']);
    // What only brushes it from above and from below hides nothing, although the two together reach as far as what does.
    expect(said(line('abcdef'), under({ x: 0, y: 60, w: 400, h: 32.4 }, { x: 0, y: 100, w: 400, h: 30 }))).toEqual(['abcdef']);
  });

  it('is nothing at all when it is not certain where its letters are, and any of it is covered', () => {
    expect(said(line('ab cd', {}, false), under())).toEqual(['ab cd']);
    expect(said(line('ab cd', {}, false), under({ x: 160, y: 80, w: 30, h: 30 }))).toEqual([]);
    expect(said(line('  ', {}, false), under())).toEqual([]);
  });

  it('is two words where a space is between them, however narrow, when it is not certain where the letters are', () => {
    const [one] = line('ab', {}, false).spans;
    const spans = [one, { ...one, str: ' ', x: 120, width: 1 }, { ...one, str: 'cd', x: 121 }];
    expect(seenOfLine(line('ab cd', { spans }), under())).toMatchObject([
      { text: 'ab', spaced: false },
      { text: 'cd', spaced: true },
    ]);
  });

  it('is only what is in the part of the page that is shown', () => {
    expect(said(line('abcdef'), { areas: [], window: { x: 120, y: 0, w: 280, h: 300 } })).toEqual(['cdef']);
  });

  it('is found on a line that stands on its side', () => {
    // Up the page from (100, 300): its letters are at x 100, and at y from 300 to 240.
    const turned = line('abcdef', { angle: 270 });
    const upwards = {
      ...turned,
      baseline: 100,
      spans: turned.spans.map(span => ({ ...span, edges: span.edges?.map(([a, b]) => [a - 400, b - 400] as const) })),
    };
    expect(said(upwards, under({ x: 80, y: 260, w: 30, h: 20 }))).toEqual(['ab', 'ef']);
    expect(said(upwards, under({ x: 110, y: 0, w: 30, h: 300 }))).toEqual(['abcdef']);
  });

  it('keeps what is written from the right in one, in the order it is read', () => {
    const str = 'שלום עולם';
    const hebrew = line(str);
    const edges = [...str].map((_, i) => [180 - i * 10, 190 - i * 10] as const);
    expect(seenOfLine({ ...hebrew, spans: [{ ...hebrew.spans[0], edges }] }, under())).toMatchObject([{ text: str, x: 100, width: 90 }]);
  });
});

describe('what can be seen of a row that somebody added', () => {
  const words = { text: 'added', x: 100, width: 50, baseline: 100, size: 12 };

  it('is all of it or nothing', () => {
    expect(seenOfWords(words, under())).toMatchObject([{ text: 'added', bold: false, angle: 0, spaced: true }]);
    expect(seenOfWords(words, under({ x: 145, y: 80, w: 30, h: 30 }))).toEqual([]);
    expect(seenOfWords(words, { areas: [], window: { x: 200, y: 0, w: 200, h: 300 } })).toEqual([]);
  });

  it('is nothing when what covers is anywhere in the box that it may stand in', () => {
    const within = { x: 90, y: 88, w: 200, h: 16 };
    expect(seenOfWords({ ...words, within }, under({ x: 250, y: 80, w: 10, h: 30 }))).toEqual([]);
    expect(seenOfWords({ ...words, within }, under({ x: 300, y: 80, w: 10, h: 30 }))).toHaveLength(1);
  });

  it('is compared with what lies at an angle in the frame of that', () => {
    const turned = { x: 100, y: -120, w: 10, h: 60, angle: 90 };
    // Turned by 90 degrees, x and y of the page are -v and u: the box is from 60 to 120 across, and 100 to 110 down.
    expect(seenOfWords({ ...words, baseline: 108 }, under(turned))).toEqual([]);
    expect(seenOfWords({ ...words, baseline: 98 }, under(turned))).toHaveLength(1);
  });
});
