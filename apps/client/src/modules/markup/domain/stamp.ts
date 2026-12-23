////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { familiesLike, fontFileFor, type FontFamily, type FontSpec } from '../../document/domain';
import { DOCUMENT_COLOURS } from '../../workspace/domain/documentColours';
////////////////////////////////////////////////////////////////////////////////////////??

type Colour = (typeof DOCUMENT_COLOURS)[number]['name'];

const colour = (wanted: Colour): string => DOCUMENT_COLOURS.find(({ name }) => name === wanted)!.value;

/** What is stamped on papers most, in the colour it is stamped in most. */
export const STAMPS = [
  { name: 'Approved', text: 'APPROVED', color: colour('Green') },
  { name: 'Draft', text: 'DRAFT', color: colour('Blue') },
  { name: 'Confidential', text: 'CONFIDENTIAL', color: colour('Red') },
  { name: 'Paid', text: 'PAID', color: colour('Green') },
  { name: 'Received', text: 'RECEIVED', color: colour('Blue') },
  { name: 'Copy', text: 'COPY', color: colour('Black') },
] as const;

/** Of one's own words, until another colour is chosen. */
export const OWN_COLOUR = colour('Red');
export const STAMP_FONT: FontSpec = { family: 'Arimo', bold: true, italic: false };
/** How large its words are when it is put down, unless it would not fit on the page. */
export const STAMP_SIZE = 28;
export const LONGEST_STAMP = 40;

/** One line, with nothing in it that cannot be seen. */
export const tidyWords = (typed: string): string =>
  typed
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();

/** The letters that Arimo has in each of its four faces: Latin, Greek and Cyrillic, and the signs that go with them. */
const STAMPABLE =
  /[\u0020-\u007e\u00a0-\u0377\u037a-\u037f\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u052f\u1e00-\u1f15\u2010-\u2027\u2030-\u205e\u20a0-\u20be\u2100-\u214f\u2190-\u2195]/;

/** The characters that cannot be stamped, each once. They would be empty boxes in the file. */
export const unstampable = (text: string): string[] => [...new Set(text)].filter(character => !STAMPABLE.test(character));

/**
 * Where each letter is looked for, one font after the other: a font that lacks one must not leave a box in its place. What a
 * file does not bring along looks different in every reader, so those fonts are left out.
 */
export const stampFonts = (font: FontSpec): FontSpec[] => [font.family, ...familiesLike(font.family)].filter(comesAlong).map(family => ({ ...font, family }));

const comesAlong = (family: FontFamily): boolean => fontFileFor({ family }) !== null;

/** Cuts text where the font changes, so that each letter is set in the first font that has it. A letter that none has is left out. */
export const runsOf = <F>(text: string, fonts: readonly F[], has: (font: F, character: string) => boolean): { text: string; font: F }[] => {
  const runs: { text: string; font: F }[] = [];
  for (const character of text) {
    const font = fonts.find(candidate => has(candidate, character));
    if (font === undefined) continue;
    const last = runs.at(-1);
    if (last?.font === font) last.text += character;
    else runs.push({ text: character, font });
  }
  return runs;
};

export interface StampLine {
  text: string;
  size: number;
  /** Where it begins, and the line it stands on, from the frame's own corner. */
  x: number;
  baseline: number;
}

export interface StampLayout {
  w: number;
  h: number;
  /** The middle of the line round it, as SVG writes a path. */
  frame: string;
  stroke: number;
  lines: StampLine[];
}

/** In sizes of its words. */
const PAD = { x: 0.55, y: 0.44 };
const STROKE = 0.09;
const RADIUS = 0.28;
const CAPITALS = 0.72;
const DATE = 0.42;
const GAP = 0.42;

const frameOf = (w: number, h: number, stroke: number, r: number): string => {
  const [left, top, right, bottom] = [stroke / 2, stroke / 2, w - stroke / 2, h - stroke / 2];
  const corner = (x: number, y: number) => `A${r} ${r} 0 0 1 ${x} ${y}`;
  return [
    `M${left + r} ${top}`,
    `H${right - r}`,
    corner(right, top + r),
    `V${bottom - r}`,
    corner(right - r, bottom),
    `H${left + r}`,
    corner(left, bottom - r),
    `V${top + r}`,
    corner(left + r, top),
    'Z',
  ].join('');
};

/**
 * A stamp's frame and its words, upright and from its own corner. The screen and the file both draw what this says, and
 * each measures the words in the letters it draws them with.
 */
export const layStamp = ({ text, date, size }: { text: string; date?: string; size: number }, widthOf: (text: string, size: number) => number): StampLayout => {
  const stroke = size * STROKE;
  const words = { text, size, width: widthOf(text, size) };
  const dated = date ? { text: date, size: size * DATE, width: widthOf(date, size * DATE) } : null;
  const w = Math.max(words.width, dated?.width ?? 0) + 2 * (stroke + size * PAD.x);

  const standing = stroke + size * (PAD.y + CAPITALS);
  const lines = [{ ...words, baseline: standing }];
  if (dated) lines.push({ ...dated, baseline: standing + size * GAP + dated.size * CAPITALS });
  const h = lines.at(-1)!.baseline + size * PAD.y + stroke;

  return {
    w,
    h,
    stroke,
    frame: frameOf(w, h, stroke, size * RADIUS),
    lines: lines.map(({ width, ...line }) => ({ ...line, x: (w - width) / 2 })),
  };
};
