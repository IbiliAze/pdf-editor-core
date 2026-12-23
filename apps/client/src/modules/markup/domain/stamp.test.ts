////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { layStamp, runsOf, stampFonts, STAMPS, tidyWords, unstampable } from './stamp';
////////////////////////////////////////////////////////////////////////////////////////??

/** Every letter half as wide as it is high. */
const half = (text: string, size: number): number => (text.length * size) / 2;

describe('how a stamp is laid out', () => {
  it('has a frame that is as wide as its words need, and the words in the middle of it', () => {
    const { w, h, lines, stroke } = layStamp({ text: 'PAID', size: 20 }, half);
    expect(lines).toHaveLength(1);
    const [{ x, baseline }] = lines;
    expect(x * 2 + half('PAID', 20)).toBeCloseTo(w);
    expect(x).toBeGreaterThan(stroke * 2);
    // As much room over the capitals as under them.
    expect(baseline - 20 * 0.72).toBeCloseTo(h - baseline);
  });

  it('puts the date under the words, smaller, and makes the frame as wide as the wider of the two', () => {
    const date = '22 December 2026';
    const plain = layStamp({ text: 'PAID', size: 20 }, half);
    const dated = layStamp({ text: 'PAID', date, size: 20 }, half);
    expect(dated.h).toBeGreaterThan(plain.h);
    expect(dated.lines.map(({ text }) => text)).toEqual(['PAID', date]);
    const [words, below] = dated.lines;
    expect(below.size).toBeLessThan(words.size);
    expect(below.baseline - below.size).toBeGreaterThan(words.baseline);
    expect(dated.w).toBeGreaterThan(plain.w);
    expect(below.x * 2 + half(date, below.size)).toBeCloseTo(dated.w);
  });

  it('keeps its proportions at every size', () => {
    const [small, large] = [10, 40].map(size => layStamp({ text: 'COPY', date: '1 May 2026', size }, half));
    expect(large.w / small.w).toBeCloseTo(4);
    expect(large.h / small.h).toBeCloseTo(4);
    expect(large.lines[1].baseline / small.lines[1].baseline).toBeCloseTo(4);
  });

  it('keeps the whole of its line inside the frame', () => {
    const { w, h, frame, stroke } = layStamp({ text: 'DRAFT', size: 20 }, half);
    const [left, right] = [/^M[\d.]+ ([\d.]+)H/.exec(frame), /V([\d.]+)A/.exec(frame)];
    expect(Number(left?.[1])).toBeCloseTo(stroke / 2);
    expect(Number(right?.[1])).toBeLessThan(h - stroke / 2);
    expect(Math.max(...[...frame.matchAll(/[\d.]+/g)].map(Number))).toBeCloseTo(w - stroke / 2);
  });
});

describe('the words of a stamp', () => {
  it('are one line, with nothing in it that cannot be seen', () => {
    expect(tidyWords('  Seen \n by\tZoe\u0308\u200b ')).toBe('Seen by Zoë');
    expect(tidyWords(' \u200b ')).toBe('');
  });

  it('are letters that every face of Arimo has, so that none becomes a box in the file', () => {
    const faces = ['regular', 'bold', 'italic', 'bolditalic'].map(face =>
      fontkit.create(readFileSync(resolve(__dirname, `../../../../public/fonts/arimo-${face}.ttf`))),
    );
    const allowed = Array.from({ length: 0x10000 }, (_, code) => code).filter(
      code => (code < 0xd800 || code > 0xdfff) && !unstampable(String.fromCodePoint(code)).length,
    );
    expect(allowed.length).toBeGreaterThan(1000);
    expect(allowed.filter(code => faces.some(face => !face.hasGlyphForCodePoint(code))).map(code => code.toString(16))).toEqual([]);
  });

  it('may be in Latin, Greek and Cyrillic letters, and what cannot be stamped is named once', () => {
    expect(unstampable('Größe, Zażółć, Ελλάδα, Жанна, £5 – €6 № 7')).toEqual([]);
    expect(unstampable('✓ 已付 ✓ שלום 🙂')).toEqual(['✓', '已', '付', 'ש', 'ל', 'ו', 'ם', '🙂']);
  });

  it('are the usual ones in colours of ink', () => {
    expect(STAMPS.map(({ name }) => name)).toEqual(['Approved', 'Draft', 'Confidential', 'Paid', 'Received', 'Copy']);
    for (const { name, text, color } of STAMPS) {
      expect(text).toBe(name.toUpperCase());
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('the fonts of a stamp', () => {
  const families = (family: Parameters<typeof stampFonts>[0]['family']) => stampFonts({ family, bold: true, italic: false }).map(font => font.family);

  it('are always ones that the file brings along, with Arimo for what the chosen one lacks', () => {
    expect(families('Lato')).toEqual(['Lato', 'Arimo']);
    expect(families('Arimo')).toEqual(['Arimo']);
    expect(families('Helvetica')).toEqual(['Arimo']);
    expect(families('Times')).toEqual(['Tinos', 'Arimo']);
    expect(families('Courier')).toEqual(['Cousine', 'Arimo']);
    expect(stampFonts({ family: 'Lato', bold: true, italic: true })[1]).toEqual({ family: 'Arimo', bold: true, italic: true });
  });

  it('change where a letter is missing, and leave out what none of them has', () => {
    const has = (font: string, letter: string) => (font === 'latin' ? /[a-z ]/ : /[a-zж]/).test(letter);
    expect(runsOf('ab жж c✓d', ['latin', 'wide'], has)).toEqual([
      { text: 'ab ', font: 'latin' },
      { text: 'жж', font: 'wide' },
      { text: ' cd', font: 'latin' },
    ]);
    expect(runsOf('✓', ['latin', 'wide'], has)).toEqual([]);
  });
});
