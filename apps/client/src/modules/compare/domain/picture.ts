////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { unionRect, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Shift, Shifts } from './shifts';
import { ABOVE, BELOW } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page as it is drawn: four bytes for a point, red, green, blue, and one that is not looked at. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Where a word is on the page of the one, of the other, or on both when it is the same word. In points of the page. */
export interface WordPlace {
  a: Rect | null;
  b: Rect | null;
  /** How large its type is on the other page, when it is another size: 1.1 is a tenth larger. */
  by?: number;
  /** Whether it runs up or down the picture. */
  isTurned?: boolean;
  /** Whether it is one letter or two. */
  isTiny?: boolean;
}

/** Something that is not words and differs, where it is on each of the two that has it. */
export interface Spot {
  a: Rect | null;
  b: Rect | null;
  isAll?: true;
}

/**
 * What is seen at a word. For one that both have: `null`, or in what it looks otherwise, which is `lined` when only the one
 * of `a` has a line through it or under it, and `unlined` when only the other has. For one that only one of them has:
 * `nothing` when there is nothing to see at its place, and `same` when the other page looks the same there.
 */
export type Seen = 'colour' | 'ground' | 'drawn' | 'lined' | 'unlined' | 'nothing' | 'same' | null;

/**
 * What is remembered of a word that has its other on another page, or in other parts: enough to say later that the two have
 * another colour or a line through them, and little enough to keep for all of them.
 */
export interface Sign {
  /** The colour that it stands on. */
  ground: Colour;
  /** The sum of what is drawn, by colour, for each point of its box, and the darkest. */
  ink: Colour;
  most: number;
  /** Of its box, in points of the picture. */
  area: number;
  /** How much of its width the fullest row of points is drawn on. */
  full: number;
  /** It has so many letters beside each other that no single one of them fills a row. */
  isLong: boolean;
  /** Of a short one its rows, from the top. */
  rows?: Rows;
  /** Where among them its baseline is. That of a word that runs up or down may be on either side, and is not known. */
  baseline?: number;
}

/** The rows of points of a word, as two lists: one object for each row would be a lot to keep for a long document. */
interface Rows {
  /** How much of the width of each is drawn on. */
  full: number[];
  /** All that is drawn in each, in points of the picture that are black. */
  ink: number[];
}

export interface PictureFound {
  spots: Spot[];
  words: Seen[];
  /** For each word that was given for one of the pages alone, what is remembered of it. */
  signs: (Sign | null)[];
  /** Whether the two have so little in common that single places say nothing. */
  isUnlike: boolean;
}

type Colour = [r: number, g: number, b: number];
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The side of a square that is looked at in one go. */
const TILE = 8;
interface Eye {
  /** So far apart are two colours that are not the same thing drawn a little differently, once both are softened. Of 255. */
  apart: number;
  /** So little is a speck, in points of the page. */
  speck: number;
  /** So much lighter, darker or more coloured as a whole is a square of another tone, whatever is in it. */
  tone: number;
}
/** A page that was written by a program is drawn the same each time, and one from a scanner is not. */
const SHARP: Eye = { apart: 36, speck: 2, tone: 14 };
const LENIENT: Eye = { apart: 50, speck: 3, tone: Infinity };
/** So little of it is seen on an even ground, where nothing else is. */
const TINT = 6;
const EVEN = 8;
/** What is further than this from the colour of the paper is something. */
const INK = 12;
/**
 * A page that is a picture of itself lies up to a point off, because it ends within one. The edge of a dark shape makes a
 * square a good deal darker for that, and fits when the square is held a point further on. Another tone fits nowhere.
 */
const BESIDE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
/** So many squares are looked at before whoever asked may rest. */
const REST = 100;
/** So much of a page that differs is all of it. */
const NEARLY_ALL = 0.55;
/** So far a sheet may lie from where it lay when it was scanned, in points of the picture. */
const SLID = 40;

/** A sheet of the same size with nothing on it. */
export const blankLike = ({ width, height }: Bitmap): Bitmap => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) });

const channelsApart = (a: Colour, b: Colour): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

const pixelsOf = ({ x, y, w, h }: Rect, scale: number, { width, height }: Bitmap, more = 0): Box => ({
  x0: Math.max(0, Math.floor(x * scale - more)),
  y0: Math.max(0, Math.floor(y * scale - more)),
  x1: Math.min(width, Math.ceil((x + w) * scale + more)),
  y1: Math.min(height, Math.ceil((y + h) * scale + more)),
});

const middle = (values: number[]): number => values.sort((p, q) => p - q)[values.length >> 1] ?? 255;

/**
 * The colour around a word: what most of its edge has. A box as narrow as an l has the letter itself along its sides, so of
 * that only what is over and under it counts.
 */
const groundOf = ({ data, width }: Bitmap, { x0, y0, x1, y1 }: Box, isTurned = false): Colour => {
  const [wide, high] = [x1 - x0, y1 - y0];
  const isNarrow = isTurned ? 2 * high < wide : 2 * wide < high;
  const values: [number[], number[], number[]] = [[], [], []];
  const take = (x: number, y: number): void => {
    for (let c = 0; c < 3; c += 1) values[c].push(data[(y * width + x) * 4 + c]);
  };
  if (!isNarrow || !isTurned) for (let x = x0; x < x1; x += 1) for (const y of [y0, y1 - 1]) take(x, y);
  if (!isNarrow || isTurned) for (let y = y0; y < y1; y += 1) for (const x of [x0, x1 - 1]) take(x, y);
  return values.map(middle) as Colour;
};

/** The colour that most of a page has. */
export const paperOf = ({ data }: Bitmap): Colour => {
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += 4 * 37) {
    const name = ((data[i] >> 2) << 12) | ((data[i + 1] >> 2) << 6) | (data[i + 2] >> 2);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const [name] = [...counts].reduce((best, one) => (one[1] > best[1] ? one : best), [0xffffff, 0]);
  // The middle of those that are counted as one, and white stays white.
  const back = (bits: number): number => (bits === 63 ? 255 : bits * 4 + 2);
  return [back((name >> 12) & 63), back((name >> 6) & 63), back(name & 63)];
};

const copyOf = (bitmap: Bitmap): Bitmap => ({ ...bitmap, data: bitmap.data.slice() });

const fill = ({ data, width }: Bitmap, { x0, y0, x1, y1 }: Box, colour: Colour): void => {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) data.set(colour, (y * width + x) * 4);
};

const isSameThere = (a: Bitmap, b: Bitmap, from: Box, to: Box): boolean => {
  if (to.x1 - to.x0 !== from.x1 - from.x0 || to.y1 - to.y0 !== from.y1 - from.y0) return false;
  for (let y = 0; y < from.y1 - from.y0; y += 1) {
    const [i, j] = [((from.y0 + y) * a.width + from.x0) * 4, ((to.y0 + y) * b.width + to.x0) * 4];
    for (let n = 0; n < (from.x1 - from.x0) * 4; n += 1) if (a.data[i + n] !== b.data[j + n]) return false;
  }
  return true;
};

/**
 * A word cut out of its page: how far each point is from the ground it stands on, and softened, so that it does not matter
 * where in a point of the picture its edges fall. Its rows run along the text, also of a word that runs up or down.
 */
interface Patch {
  width: number;
  height: number;
  ground: Colour;
  raw: Float32Array;
  soft: Float32Array;
  /** The sum of all, by colour, and the darkest. */
  sum: Colour;
  most: number;
}

const patchOf = (bitmap: Bitmap, box: Box, isTurned = false): Patch => {
  const ground = groundOf(bitmap, box, isTurned);
  const [wide, high] = [box.x1 - box.x0, box.y1 - box.y0];
  const [width, height] = isTurned ? [high, wide] : [wide, high];
  const raw = new Float32Array(width * height * 3);
  const sum: Colour = [0, 0, 0];
  let most = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = ((box.y0 + (isTurned ? x : y)) * bitmap.width + box.x0 + (isTurned ? y : x)) * 4;
      for (let c = 0; c < 3; c += 1) {
        const value = bitmap.data[at + c] - ground[c];
        raw[(y * width + x) * 3 + c] = value;
        sum[c] += value;
        most = Math.max(most, Math.abs(value));
      }
    }
  }
  const soft = new Float32Array(raw.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let total = 0;
        for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v += 1)
          for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u += 1) total += raw[(v * width + u) * 3 + c];
        soft[(y * width + x) * 3 + c] = total / 9;
      }
    }
  }
  return { width, height, ground, raw, soft, sum, most };
};

/** How far something is from all that lies between the least and the most around a point. Beside the box of the word is what it stands on. */
const outside = (value: number, { soft, width, height }: Patch, x: number, y: number, c: number): number => {
  let [least, most] = [Infinity, -Infinity];
  for (let v = y - 1; v <= y + 1; v += 1) {
    for (let u = x - 1; u <= x + 1; u += 1) {
      const other = u < 0 || v < 0 || u >= width || v >= height ? 0 : soft[(v * width + u) * 3 + c];
      least = Math.min(least, other);
      most = Math.max(most, other);
    }
  }
  return Math.max(0, least - value, value - most);
};

/**
 * How much of what is drawn in the one is not in the other, or is another colour there, in parts of all that is drawn. The
 * stem of an I that falls between two points of the picture is on both of them, and half as dark. Among more letters that
 * is lost, but it is most of what there is of one letter or two, so of those anything between two points that are beside
 * each other is the same. That such a word is set in another type is seen on the words around it.
 */
const strangeIn = (a: Patch, b: Patch, isTiny: boolean): number => {
  let [strange, all] = [0, 0];
  for (let y = 0; y < a.height; y += 1) {
    for (let x = 0; x < a.width; x += 1) {
      const at = (y * a.width + x) * 3;
      const ink = Math.max(Math.abs(a.soft[at]), Math.abs(a.soft[at + 1]), Math.abs(a.soft[at + 2]));
      all += ink;
      if (ink < 20) continue;
      if (isTiny) {
        strange += Math.max(0, Math.min(ink, Math.max(...[0, 1, 2].map(c => outside(a.soft[at + c], b, x, y, c)))) - 0.2 * ink);
        continue;
      }
      let least = ink;
      for (let v = Math.max(0, y - 1); v <= Math.min(b.height - 1, y + 1); v += 1) {
        for (let u = Math.max(0, x - 1); u <= Math.min(b.width - 1, x + 1); u += 1) {
          const other = (v * b.width + u) * 3;
          least = Math.min(
            least,
            Math.max(Math.abs(a.soft[at] - b.soft[other]), Math.abs(a.soft[at + 1] - b.soft[other + 1]), Math.abs(a.soft[at + 2] - b.soft[other + 2])),
          );
        }
      }
      strange += Math.max(0, least - 0.2 * ink);
    }
  }
  return all ? strange / all : 0;
};

/** The rows of a word, without so many points at its beginning and its end. */
const rowsOf = ({ raw, width, height }: Patch, [first, last]: readonly [number, number]): Rows => {
  const rows: Rows = { full: [], ink: [] };
  for (let y = 0; y < height; y += 1) {
    let [count, sum] = [0, 0];
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 3;
      const ink = Math.max(Math.abs(raw[at]), Math.abs(raw[at + 1]), Math.abs(raw[at + 2]));
      if (ink > 60 && x >= first && x < width - last) count += 1;
      sum += ink;
    }
    rows.full.push(count / (width - first - last));
    rows.ink.push(sum / 255);
  }
  return rows;
};

/** How a word lies in its box, which is cut out along whole points of the picture. */
interface Laid {
  baseline?: number;
  /** How many points at its beginning and at its end are left out, because the word reaches over a small part of them only. */
  ends: readonly [number, number];
}

/** Of a point at the end of a word so much has to be the word's, or a line through the word is hardly seen there. */
const OF_POINT = 0.6;

const laidIn = ({ x, y, w, h }: Rect, scale: number, { x0, x1, y0, y1 }: Box, isTurned = false): Laid => {
  const [from, to, first, last] = isTurned ? [y, y + h, y0, y1] : [x, x + w, x0, x1];
  const ends = [first + 1 - from * scale < OF_POINT ? 1 : 0, to * scale - (last - 1) < OF_POINT ? 1 : 0] as const;
  return { ends, ...(!isTurned && { baseline: (y + (h * ABOVE) / (ABOVE + BELOW)) * scale - y0 }) };
};

const signOf = (patch: Patch, { baseline, ends }: Laid): Sign => {
  const { width, height, ground, sum, most } = patch;
  const isLong = width > 1.5 * height;
  const rows = rowsOf(patch, isLong || width < 4 ? [0, 0] : ends);
  return {
    ground,
    ink: sum.map(value => value / (width * height)) as Colour,
    most,
    area: width * height,
    full: Math.max(...rows.full),
    isLong,
    ...(!isLong && { rows, baseline }),
  };
};

/** From here on a row of points is a line and no row of letters, in parts of the width of the word, and so much more than on the other. */
const LINE = { least: 0.96, more: 0.08 };
/**
 * A short word is only a few points of the picture wide. One at its end is lost, and its letters by themselves fill a good
 * part of it. But a line is so much more of what is drawn, wherever in a point the edges of the letters fall.
 */
const LINE_OF_SHORT = { least: 0.88, more: 0.12, ink: 1.08 };
/** So much more has to be drawn in such a row, in parts of its width and of the darkest point: of a line, and of what only belongs to the shape of a letter. */
const MORE_INK = { line: 0.2, shape: 0.35 };

type ShortSign = Sign & Required<Pick<Sign, 'rows'>>;
const isShort = (sign: Sign): sign is ShortSign => sign.rows !== undefined;

/** Rows that follow on each other, and how much more is drawn there. */
interface Band {
  from: number;
  to: number;
  more: number;
  /** The same, when the other is held where most is drawn in it, a row further up or down. */
  moreMoved: number;
}

/** The rows that are full in the one, and at the same height in the other are not, each with those that follow on it. */
const fullIn = (one: ShortSign, other: ShortSign): Band[] => {
  const bands: Band[] = [];
  // Where in a point of the picture a thin stroke falls says in which of two rows it is, or whether half of it is in each.
  const near = (values: readonly number[], y: number): number[] => values.slice(Math.max(0, y - 1), Math.max(0, y + 2));
  const inkNear = ({ rows }: ShortSign, y: number): number => near(rows.ink, y).reduce((sum, ink) => sum + ink, 0);
  const all = (Math.max(one.most, other.most) * (one.area / one.rows.full.length)) / 255;
  for (const [y, full] of one.rows.full.entries()) {
    const beside = Math.max(0, ...near(other.rows.full, y));
    const more = (inkNear(one, y) - inkNear(other, y)) / all;
    const moreMoved = (inkNear(one, y) - Math.max(...[y - 1, y, y + 1].map(row => inkNear(other, row)))) / all;
    if (full < LINE_OF_SHORT.least || full - beside <= LINE_OF_SHORT.more || more < MORE_INK.line) continue;
    const last = bands.at(-1);
    if (last && y - last.to <= 1) Object.assign(last, { to: y, more: Math.max(last.more, more), moreMoved: Math.max(last.moreMoved, moreMoved) });
    else bands.push({ from: y, to: y, more, moreMoved });
  }
  return bands;
};

/** A line through a word lies so high over its baseline, in parts of the size of its type. */
const THROUGH = { from: 0.12, to: 0.43 };

/**
 * Whether a full row lies where somebody draws a line: through the middle of the letters, or under them. On the baseline
 * and at their top it is a part of their shape, as the feet of an l are, and the two bars of a Z.
 */
const isAsLine = ({ rows, baseline }: ShortSign, { from, to }: { from: number; to: number }): boolean => {
  if (baseline === undefined) return true;
  const over = ((baseline - (from + to + 1) / 2) * (ABOVE + BELOW)) / rows.full.length;
  return from > baseline - 0.2 || (over > THROUGH.from && over < THROUGH.to);
};

/** The fullest row where a line may lie. Of a long word that is any of them. */
const fullestAsLine = (sign: Sign): number =>
  isShort(sign) ? Math.max(0, ...sign.rows.full.flatMap((full, y) => (isAsLine(sign, { from: y, to: y }) ? [full] : []))) : sign.full;

/** So little of a box is drawn on that nothing can be said of it: white words on white. */
const FAINT = 0.004 * 255;
/** So much less dark is what is grey and not black, in parts of the darkest point, and in parts of all that is drawn. */
const PALER = { most: 0.3, ink: 0.2 };

/** In what a word, or a part of one, looks otherwise, and whether that is plain by itself, also when it is only of a part. */
export interface LooksApart {
  how: 'ground' | 'colour' | 'drawn' | 'lined' | 'unlined';
  isPlain: boolean;
}

/** In what the same word is drawn otherwise, whatever it stands on. */
const drawnApart = (one: Sign, other: Sign, { isResized, isPart, isPictured }: Record<'isResized' | 'isPart' | 'isPictured', boolean>): LooksApart | null => {
  const [mass, otherMass] = [Math.hypot(...one.ink), Math.hypot(...other.ink)];
  if (Math.max(mass, otherMass) < FAINT) return null;
  if (Math.min(mass, otherMass) < 0.15 * Math.max(mass, otherMass)) return { how: 'colour', isPlain: false };
  const turned = 1 - (one.ink[0] * other.ink[0] + one.ink[1] * other.ink[1] + one.ink[2] * other.ink[2]) / (mass * otherMass);
  if (turned > 0.03) return { how: 'colour', isPlain: true };
  // A thin letter that falls between two points of the picture is half as dark on each of them, and is no less in all. A
  // part of a word has other letters, so of that there is only its darkest point to go by.
  const all = isPart || isResized ? otherMass : (otherMass * other.area) / one.area;
  const isPaler = Math.abs(one.most - other.most) > PALER.most * Math.max(one.most, other.most);
  if (isPaler && (isPart || Math.abs(mass - all) > PALER.ink * Math.max(mass, all))) return { how: 'colour', isPlain: false };
  // A line through a word or under it goes from end to end, and no row of letters does.
  const inkOf = ({ ink }: Sign): number => Math.hypot(...ink);
  if (one.isLong && other.isLong) {
    if (Math.max(one.full, other.full) <= LINE.least || Math.abs(one.full - other.full) <= LINE.more) return null;
    return { how: one.full > other.full ? 'lined' : 'unlined', isPlain: true };
  }
  if (isResized) return null;
  if (isPart || !isShort(one) || !isShort(other)) {
    // A part of a word is held against the whole by how dense it is, and its rows are not those of the whole.
    const [full, otherFull] = [fullestAsLine(one), fullestAsLine(other)];
    const [lined, plain] = full > otherFull ? [one, other] : [other, one];
    if (Math.max(full, otherFull) <= LINE_OF_SHORT.least || Math.abs(full - otherFull) <= LINE_OF_SHORT.more) return null;
    return inkOf(lined) > LINE_OF_SHORT.ink * inkOf(plain) ? { how: lined === one ? 'lined' : 'unlined', isPlain: false } : null;
  }
  // The feet of an I fill a row as a line does, but there is one under it and one over it, and a line is one alone.
  const bands = [fullIn(one, other), fullIn(other, one)] as const;
  if (!bands[0].length && !bands[1].length) return null;
  const [own, bare, [band]] = bands[0].length ? [one, other, bands[0]] : [other, one, bands[1]];
  if (bands[0].length + bands[1].length > 1 || !isAsLine(own, band))
    return bands.flat().some(({ more, moreMoved }) => (isPictured ? moreMoved : more) >= MORE_INK.shape) ? { how: 'drawn', isPlain: false } : null;
  if ((inkOf(own) * own.area) / bare.area <= LINE_OF_SHORT.ink * inkOf(bare)) return null;
  return { how: own === one ? 'lined' : 'unlined', isPlain: false };
};

/**
 * In what the same word looks otherwise, by what is remembered of it on each side. Set in another size, a short word says
 * nothing of a line. `isPart` says that one of the two is only a part of the word, which was parted at the end of a row.
 */
export const signsApart = (one: Sign, other: Sign, { isResized = false, isPart = false, isPictured = false } = {}): LooksApart | null => {
  const apart = channelsApart(one.ground, other.ground);
  if (apart <= 2 * TINT) return drawnApart(one, other, { isResized, isPart, isPictured });
  // In a picture of a page a line under small type is so soft that it reaches the edge of the word, which seems to be a shade darker.
  const line = isPictured && apart <= 4 * TINT ? drawnApart(one, other, { isResized, isPart, isPictured }) : null;
  return line?.how === 'lined' || line?.how === 'unlined' ? line : { how: 'ground', isPlain: true };
};

/** A part of a picture in another size, each point from the four around its place. */
const resized = ({ data, width }: Bitmap, { x0, y0, x1, y1 }: Box, wide: number, high: number): Bitmap => {
  const to = new Uint8ClampedArray(wide * high * 4);
  for (let y = 0; y < high; y += 1) {
    const v = Math.min(y1 - 1, Math.max(y0, y0 + ((y + 0.5) * (y1 - y0)) / high - 0.5));
    const [top, down] = [Math.floor(v), v - Math.floor(v)];
    const under = Math.min(y1 - 1, top + 1);
    for (let x = 0; x < wide; x += 1) {
      const u = Math.min(x1 - 1, Math.max(x0, x0 + ((x + 0.5) * (x1 - x0)) / wide - 0.5));
      const [left, along] = [Math.floor(u), u - Math.floor(u)];
      const right = Math.min(x1 - 1, left + 1);
      for (let c = 0; c < 4; c += 1) {
        const at = (i: number, j: number): number => data[(j * width + i) * 4 + c];
        to[(y * wide + x) * 4 + c] =
          (1 - down) * ((1 - along) * at(left, top) + along * at(right, top)) + down * ((1 - along) * at(left, under) + along * at(right, under));
      }
    }
  }
  return { width: wide, height: high, data: to };
};

/** Which points of a row go into each point of a smaller one, and with how much of theirs. */
const sharesOf = (from: number, size: number): { first: number; shares: number[] }[] =>
  Array.from({ length: Math.max(1, Math.round(size)) }, (_, at) => {
    const [start, end] = [(at * from) / size, Math.min(from, ((at + 1) * from) / size)];
    const first = Math.min(from - 1, Math.floor(start));
    const shares = Array.from({ length: Math.max(1, Math.ceil(end) - first) }, (_share, n) => Math.min(end, first + n + 1) - Math.max(start, first + n));
    const all = shares.reduce((sum, share) => sum + share, 0);
    return { first, shares: all > 0 ? shares.map(share => share / all) : [1] };
  });

/**
 * A page in a smaller size, in which every point counts by how much of it falls into the new one. `wide` and `high` need
 * not be whole points: a page seldom ends on one. An engine that makes a picture smaller takes only the four points around
 * each place, so that a thin stem is dark or pale, or gone, by where it happens to lie.
 */
export function* madeSmaller({ data, width, height }: Bitmap, wide: number, high: number): Generator<void, Bitmap> {
  const [columns, rows] = [sharesOf(width, wide), sharesOf(height, high)];
  const across = new Float32Array(columns.length * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (const [x, { first, shares }] of columns.entries()) {
      for (let n = 0; n < shares.length; n += 1) {
        const from = (y * width + first + n) * 4;
        for (let c = 0; c < 3; c += 1) across[(y * columns.length + x) * 3 + c] += shares[n] * data[from + c];
      }
    }
    if (y % 40 === 39) yield;
  }
  const to = new Uint8ClampedArray(columns.length * rows.length * 4).fill(255);
  for (const [y, { first, shares }] of rows.entries()) {
    for (let x = 0; x < columns.length; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let sum = 0;
        for (let n = 0; n < shares.length; n += 1) sum += shares[n] * across[((first + n) * columns.length + x) * 3 + c];
        to[(y * columns.length + x) * 4 + c] = sum;
      }
    }
    if (y % 40 === 39) yield;
  }
  return { width: columns.length, height: rows.length, data: to };
}

/** So much of what is drawn may lie elsewhere, and more when one of the two was put into another size. */
const STRANGE = 0.1;
const RESIZED = 0.2;

/** In what the same word looks otherwise on two pages. */
const lookOf = (
  a: Bitmap,
  b: Bitmap,
  from: Box,
  to: Box,
  laid: readonly [a: Laid, b: Laid],
  { by, isTurned = false, isTiny = false, isPictured }: Omit<WordPlace, 'a' | 'b'> & { isPictured: boolean },
): Seen => {
  if (by) {
    const [width, height] = [from.x1 - from.x0, from.y1 - from.y0];
    const [long, otherLong] = isTurned ? [height, to.y1 - to.y0] : [width, to.x1 - to.x0];
    // A word that is wider than its size says is set in another type.
    if (Math.abs(otherLong / by - long) > 3 + 0.07 * long) return 'drawn';
    return lookOf(a, resized(b, to, width, height), from, { x0: 0, y0: 0, x1: width, y1: height }, [laid[0], laid[0]], { by: 0, isTurned, isTiny, isPictured });
  }
  const [one, other] = [patchOf(a, from, isTurned), patchOf(b, to, isTurned)];
  const [wide, wider] = [one.width, other.width].sort((p, q) => p - q);
  const [high, higher] = [one.height, other.height].sort((p, q) => p - q);
  const [sign, otherSign] = [signOf(one, laid[0]), signOf(other, laid[1])];
  const how = signsApart(sign, otherSign, { isResized: by === 0, isPictured })?.how ?? null;
  if (how !== 'ground' && (wider - wide > 2 + 0.07 * wide || higher - high > 2 + 0.12 * high)) return 'drawn';
  if (how || Math.max(Math.hypot(...sign.ink), Math.hypot(...otherSign.ink)) < FAINT) return how;
  return Math.max(strangeIn(one, other, isTiny), strangeIn(other, one, isTiny)) > (by === 0 ? RESIZED : STRANGE) ? 'drawn' : null;
};

/** After so many rows of points whoever asked for it may rest. */
const ROWS = 200;

/** Softens a whole page, in three rows of numbers beside each other. */
function* softened({ data, width, height }: Bitmap): Generator<void, Uint8Array> {
  const across = new Uint16Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [left, here, right] = [y * width + Math.max(0, x - 1), y * width + x, y * width + Math.min(width - 1, x + 1)];
      for (let c = 0; c < 3; c += 1) across[here * 3 + c] = data[left * 4 + c] + data[here * 4 + c] + data[right * 4 + c];
    }
    if (y % ROWS === ROWS - 1) yield;
  }
  const soft = new Uint8Array(across.length);
  const row = width * 3;
  for (let y = 0; y < height; y += 1) {
    const [up, here, down] = [Math.max(0, y - 1) * row, y * row, Math.min(height - 1, y + 1) * row];
    for (let x = 0; x < row; x += 1) soft[here + x] = (across[up + x] + across[here + x] + across[down + x]) / 9;
    if (y % ROWS === ROWS - 1) yield;
  }
  return soft;
}

interface Side {
  bitmap: Bitmap;
  soft: Uint8Array;
  paper: Colour;
}

/** What is strange in a square: so many points, and between which they lie. */
interface Strange extends Box {
  count: number;
}

/** Looks for what is drawn in a square of the one at its place on the other, `dx` and `dy` points of the picture away. */
const strangeAt = (one: Side, other: Side, tile: Box, dx: number, dy: number, { apart: most, tone }: Eye): Strange | null => {
  const { width, height } = other.bitmap;
  const own = one.bitmap.width;
  const by = [0, 1, 2].map(c => other.paper[c] - one.paper[c]);
  const found: Strange = { count: 0, x0: Infinity, y0: Infinity, x1: 0, y1: 0 };
  const low = [255, 255, 255, 255, 255, 255];
  const high = [0, 0, 0, 0, 0, 0];
  const sums = [0, 0, 0, 0, 0, 0];
  const apart = (at: number, x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 255;
    const to = (y * width + x) * 3;
    return Math.max(
      Math.abs(one.soft[at] + by[0] - other.soft[to]),
      Math.abs(one.soft[at + 1] + by[1] - other.soft[to + 1]),
      Math.abs(one.soft[at + 2] + by[2] - other.soft[to + 2]),
    );
  };
  for (let y = tile.y0; y < tile.y1; y += 1) {
    for (let x = tile.x0; x < tile.x1; x += 1) {
      const at = (y * own + x) * 3;
      const [u, v] = [Math.min(width - 1, Math.max(0, x + dx)), Math.min(height - 1, Math.max(0, y + dy))];
      const to = (v * width + u) * 3;
      for (let c = 0; c < 3; c += 1) {
        const [p, q] = [one.soft[at + c] + by[c], other.soft[to + c]];
        low[c] = Math.min(low[c], p);
        high[c] = Math.max(high[c], p);
        low[c + 3] = Math.min(low[c + 3], q);
        high[c + 3] = Math.max(high[c + 3], q);
        sums[c] += p;
        sums[c + 3] += q;
      }
      const ink = Math.max(Math.abs(one.soft[at] - one.paper[0]), Math.abs(one.soft[at + 1] - one.paper[1]), Math.abs(one.soft[at + 2] - one.paper[2]));
      if (ink <= most || apart(at, x + dx, y + dy) <= most) continue;
      let isKnown = false;
      for (let n = -1; n <= 1 && !isKnown; n += 1) for (let m = -1; m <= 1 && !isKnown; m += 1) isKnown = apart(at, x + dx + m, y + dy + n) <= most;
      if (isKnown) continue;
      found.count += 1;
      found.x0 = Math.min(found.x0, x);
      found.y0 = Math.min(found.y0, y);
      found.x1 = Math.max(found.x1, x + 1);
      found.y1 = Math.max(found.y1, y + 1);
    }
  }
  if (found.count) return found;
  // A pale colour is seen when there is enough of it, and nowhere is it far from the paper.
  const points = (tile.x1 - tile.x0) * (tile.y1 - tile.y0);
  const isEven = low.every((value, c) => high[c] - value <= EVEN);
  const further = Math.max(...[0, 1, 2].map(c => Math.abs(sums[c] - sums[c + 3]))) / points;
  if (further > tone || (isEven && further > TINT)) return { count: points / 4, ...tile };
  return null;
};

/** How far a scanned sheet lies from where the other lay, read off how much is on each of its rows and columns. */
const slidBy = (one: Side, other: Side): Shift => {
  const profile = ({ bitmap: { width, height }, soft, paper }: Side, isDown: boolean): Float64Array => {
    const sums = new Float64Array(isDown ? height : width);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) sums[isDown ? y : x] += Math.abs(soft[(y * width + x) * 3 + 1] - paper[1]);
    const mean = sums.reduce((sum, value) => sum + value, 0) / sums.length;
    return sums.map(value => value - mean);
  };
  const best = (a: Float64Array, b: Float64Array): number => {
    let [most, at] = [-Infinity, 0];
    for (let by = 0 - SLID; by <= SLID; by += 1) {
      let sum = 0;
      for (let i = Math.max(0, 0 - by); i < Math.min(a.length, b.length - by); i += 1) sum += a[i] * b[i + by];
      if (sum > most) [most, at] = [sum, by];
    }
    return at;
  };
  return { dx: best(profile(one, false), profile(other, false)), dy: best(profile(one, true), profile(other, true)) };
};

/** A part of a scan this large lies as a whole where it lies, and a sheet that lay askew has each a little further on. */
const BLOCK = 96;
/** So far from where most of the sheet lies. */
const ASKEW = 9;

/** How far a part of a scan lies from where it lies on the other one, by where the two fit best. */
const blockSlid = (one: Side, other: Side, x0: number, y0: number, near: Shift): Shift => {
  const [width, wide, high] = [one.bitmap.width, other.bitmap.width, other.bitmap.height];
  const [x1, y1] = [Math.min(width, x0 + BLOCK), Math.min(one.bitmap.height, y0 + BLOCK)];
  const by = other.paper[1] - one.paper[1];
  const misfit = (dx: number, dy: number): number => {
    let sum = 0;
    for (let y = y0; y < y1; y += 2) {
      for (let x = x0; x < x1; x += 2) {
        const [u, v] = [x + dx, y + dy];
        const value = u < 0 || v < 0 || u >= wide || v >= high ? other.paper[1] : other.soft[(v * wide + u) * 3 + 1];
        sum += Math.abs(one.soft[(y * width + x) * 3 + 1] + by - value);
      }
    }
    // Where there is little to go by, it lies as all the rest does.
    return sum + 40 * Math.hypot(dx - near.dx, dy - near.dy);
  };
  let best = { ...near, sum: misfit(near.dx, near.dy) };
  const look = (step: number, reach: number): void => {
    const { dx, dy } = best;
    for (let n = 0 - reach; n <= reach; n += step) {
      for (let m = 0 - reach; m <= reach; m += step) {
        const sum = misfit(dx + m, dy + n);
        if (sum < best.sum) best = { dx: dx + m, dy: dy + n, sum };
      }
    }
  };
  look(3, ASKEW);
  look(1, 1);
  return best;
};

/** Puts what is strange together with what is strange beside it. */
const spotsOf = (tiles: readonly (Strange & { side: 'a' | 'b'; dx: number; dy: number })[], scale: number, least: number, isScan: boolean): Spot[] => {
  const NEAR = 1.5 * TILE;
  const groups: { box: Box; a: number; b: number; dx: number; dy: number }[] = [];
  for (const { side, dx, dy, count, ...own } of tiles) {
    let group = { box: own as Box, a: 0, b: 0, dx, dy };
    group[side] = count;
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      const { box } = groups[i];
      if (box.x0 - NEAR > group.box.x1 || box.x1 + NEAR < group.box.x0 || box.y0 - NEAR > group.box.y1 || box.y1 + NEAR < group.box.y0) continue;
      const [other] = groups.splice(i, 1);
      group = {
        ...other,
        box: { x0: Math.min(box.x0, group.box.x0), y0: Math.min(box.y0, group.box.y0), x1: Math.max(box.x1, group.box.x1), y1: Math.max(box.y1, group.box.y1) },
        a: other.a + group.a,
        b: other.b + group.b,
      };
      // It is larger now, and may touch one that it did not.
      i = groups.length;
    }
    groups.push(group);
  }
  return groups
    .filter(({ a, b, box }) => a + b >= least && (!isScan || Math.min(box.x1 - box.x0, box.y1 - box.y0) >= scale))
    .map(({ box, a, b, dx, dy }) => {
      const at = (x: number, y: number): Rect => ({
        x: (box.x0 + x) / scale,
        y: (box.y0 + y) / scale,
        w: (box.x1 - box.x0) / scale,
        h: (box.y1 - box.y0) / scale,
      });
      // What is on one of the two alone was put in or taken out. Of a scan that is not said: an 8 is a 3 with something more.
      const isOnly = (own: number, other: number): boolean => !isScan && own < 0.1 * other;
      return { a: isOnly(a, b) ? null : at(0, 0), b: isOnly(b, a) ? null : at(dx, dy) };
    });
};

/**
 * Compares two pages as they are drawn. Words are looked at one by one, each beside its other wherever that stands, and are
 * then painted over, so that what is left is all that is not words. That is looked for in its place on the other page, and
 * where the words around it have gone. What is only drawn a little differently, as by another program, is not told.
 * `isPictured` says that one of the two is a picture of itself, and that both were drawn as such.
 */
export function* comparePictures(
  a: Bitmap,
  b: Bitmap,
  scale: number,
  words: readonly WordPlace[],
  shifts: Shifts,
  isPictured = false,
): Generator<void, PictureFound> {
  const [one, other] = [copyOf(a), copyOf(b)];
  yield;
  const seen: Seen[] = [];
  const signs: (Sign | null)[] = [];
  for (const [n, word] of words.entries()) {
    const [from, to] = [word.a && pixelsOf(word.a, scale, a), word.b && pixelsOf(word.b, scale, b)];
    const isOut = [from, to].some(box => box && (box.x1 - box.x0 < 2 || box.y1 - box.y0 < 2));
    signs.push(null);
    if (isOut) seen.push(null);
    else if (from && to) {
      const laid = [laidIn(word.a as Rect, scale, from, word.isTurned), laidIn(word.b as Rect, scale, to, word.isTurned)] as const;
      seen.push(isSameThere(a, b, from, to) ? null : lookOf(a, b, from, to, laid, { ...word, isPictured }));
    } else {
      const [bitmap, box] = from ? [a, from] : [b, to as Box];
      const patch = patchOf(bitmap, box, word.isTurned);
      signs[n] = signOf(patch, laidIn((word.a ?? word.b) as Rect, scale, box, word.isTurned));
      const isEmpty = Math.hypot(...patch.sum) < 0.002 * 255 * patch.width * patch.height;
      seen.push(isEmpty ? 'nothing' : a.width === b.width && a.height === b.height && isSameThere(a, b, box, box) ? 'same' : null);
    }
    for (const [bitmap, page, rect] of [[a, one, word.a] as const, [b, other, word.b] as const]) {
      if (!rect) continue;
      // Slanted letters reach over the box of their word.
      const box = pixelsOf(rect, scale, bitmap, 1 + 0.06 * rect.h * scale);
      fill(page, box, groundOf(bitmap, box, word.isTurned));
    }
    if (n % 100 === 99) yield;
  }
  yield;

  const isSameSize = a.width === b.width && a.height === b.height;
  if (isSameSize && isSameThere(one, other, { x0: 0, y0: 0, x1: a.width, y1: a.height }, { x0: 0, y0: 0, x1: b.width, y1: b.height }))
    return { spots: [], words: seen, signs, isUnlike: false };
  function* sideOf(bitmap: Bitmap): Generator<void, Side> {
    const soft = yield* softened(bitmap);
    return { bitmap, soft, paper: paperOf(bitmap) };
  }
  const [left, right] = [yield* sideOf(one), yield* sideOf(other)];
  yield;

  const spots: Spot[] = [];
  const whole = { x: 0, y: 0, w: a.width / scale, h: a.height / scale };
  // Two scans have paper of two kinds, which nobody would call a change. Other pages have the colour that they were given.
  if (channelsApart(left.paper, right.paper) > (words.length ? 2 * TINT : 4 * TINT))
    spots.push({ a: whole, b: { x: 0, y: 0, w: b.width / scale, h: b.height / scale }, isAll: true });

  const eye = words.length ? SHARP : LENIENT;
  const slid = words.length ? null : slidBy(left, right);
  yield;
  const strange: (Strange & { side: 'a' | 'b'; dx: number; dy: number })[] = [];
  let [inked, looked] = [0, 0];
  for (const side of ['a', 'b'] as const) {
    const [from, to] = side === 'a' ? [left, right] : [right, left];
    const moved = side === 'a' ? shifts : shifts.reversed();
    const { width, height, data } = from.bitmap;
    const blocks = new Map<string, Shift>();
    const slidAt = (x: number, y: number): Shift => {
      const [left0, top0] = [x - (x % BLOCK), y - (y % BLOCK)];
      const name = `${left0} ${top0}`;
      const known =
        blocks.get(name) ?? blockSlid(from, to, left0, top0, side === 'a' ? (slid as Shift) : { dx: 0 - (slid as Shift).dx, dy: 0 - (slid as Shift).dy });
      blocks.set(name, known);
      return known;
    };
    for (let y0 = 0; y0 < height; y0 += TILE) {
      for (let x0 = 0; x0 < width; x0 += TILE) {
        const tile = { x0, y0, x1: Math.min(width, x0 + TILE), y1: Math.min(height, y0 + TILE) };
        let hasInk = false;
        for (let y = y0; y < tile.y1 && !hasInk; y += 1)
          for (let x = x0; x < tile.x1 && !hasInk; x += 1) {
            const at = (y * width + x) * 4;
            hasInk =
              Math.max(Math.abs(data[at] - from.paper[0]), Math.abs(data[at + 1] - from.paper[1]), Math.abs(data[at + 2] - from.paper[2])) >
              (words.length ? TINT : INK);
          }
        if (!hasInk) continue;
        inked += 1;
        if (isSameSize && isSameThere(from.bitmap, to.bitmap, tile, tile)) continue;
        looked += 1;
        if (looked % REST === 0) yield;
        const rect = { x: x0 / scale, y: y0 / scale, w: TILE / scale, h: TILE / scale };
        const near: Shift[] = [
          ...(slid ? [slidAt(x0, y0)] : []),
          { dx: 0, dy: 0 },
          ...moved.near(rect).map(({ dx, dy }) => ({ dx: Math.round(dx * scale), dy: Math.round(dy * scale) })),
        ];
        const ways = isPictured ? [...near, ...near.flatMap(({ dx, dy }) => BESIDE.map(([x, y]) => ({ dx: dx + x, dy: dy + y })))] : near;
        let least: (Strange & Shift) | null = null;
        for (const { dx, dy } of ways) {
          const found = strangeAt(from, to, tile, dx, dy, eye);
          if (!found) {
            least = null;
            break;
          }
          if (!least || found.count < least.count) least = { ...found, dx, dy };
        }
        if (!least) continue;
        // All of it is told in the frame of `a`.
        const { dx, dy, count, ...box } = least;
        const back = side === 'a' ? box : { x0: box.x0 + dx, y0: box.y0 + dy, x1: box.x1 + dx, y1: box.y1 + dy };
        strange.push({ ...back, count, side, dx: side === 'a' ? dx : 0 - dx, dy: side === 'a' ? dy : 0 - dy });
      }
    }
  }
  yield;
  const single = spotsOf(strange, scale, eye.speck * scale, !words.length);
  const around = unionRect(single.flatMap(spot => spot.a ?? spot.b ?? []));
  const isUnlike = strange.length > NEARLY_ALL * inked && around !== null && around.w * around.h > NEARLY_ALL * whole.w * whole.h;
  if (isUnlike) return { spots: [{ a: whole, b: { x: 0, y: 0, w: b.width / scale, h: b.height / scale }, isAll: true }], words: seen, signs, isUnlike };
  return { spots: [...spots, ...single], words: seen, signs, isUnlike };
}
