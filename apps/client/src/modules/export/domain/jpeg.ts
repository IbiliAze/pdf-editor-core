//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Size } from './smaller';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Writes a baseline JPEG whose numbers are the samples as they are, with one component or four. A browser makes one of
 * three alone, which are red, green and blue: a grey picture would lose what its own grey means, and one in the four inks
 * of a printer could not be written at all.
 */

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22,
  15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

/** The tables of the standard, annex K: how coarse each part of a block may be, and the codes for what is left of it. */
const COARSENESS = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103,
  77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
];
const DC = { counts: [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const AC = {
  counts: [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d],
  values: [
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42,
    0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35,
    0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67,
    0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98,
    0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7,
    0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4,
    0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa,
  ],
};

interface Codes {
  code: Uint16Array;
  length: Uint8Array;
}

const codesOf = ({ counts, values }: typeof DC): Codes => {
  const codes: Codes = { code: new Uint16Array(256), length: new Uint8Array(256) };
  let [code, at] = [0, 0];
  for (const [i, count] of counts.entries()) {
    for (let n = 0; n < count; n += 1) {
      codes.code[values[at]] = code;
      codes.length[values[at]] = i + 1;
      code += 1;
      at += 1;
    }
    code <<= 1;
  }
  return codes;
};
const DC_CODES = codesOf(DC);
const AC_CODES = codesOf(AC);

/** From 0 to 1, on the scale that programs share. */
const coarsenessAt = (quality: number): number[] => {
  const percent = Math.min(100, Math.max(1, Math.round(quality * 100)));
  const scale = percent < 50 ? 5000 / percent : 200 - percent * 2;
  return COARSENESS.map(value => Math.min(255, Math.max(1, Math.floor((value * scale + 50) / 100))));
};

/** Bytes as they come, bit by bit. */
class Output {
  private bytes = new Uint8Array(1 << 16);
  private size = 0;
  private held = 0;
  private holds = 0;

  byte(value: number): void {
    if (this.size === this.bytes.length) {
      const larger = new Uint8Array(this.bytes.length * 2);
      larger.set(this.bytes);
      this.bytes = larger;
    }
    this.bytes[this.size] = value;
    this.size += 1;
  }

  all(values: readonly number[]): void {
    for (const value of values) this.byte(value);
  }

  bits(value: number, length: number): void {
    this.held = (this.held << length) | (value & ((1 << length) - 1));
    this.holds += length;
    while (this.holds >= 8) {
      const byte = (this.held >> (this.holds - 8)) & 0xff;
      this.byte(byte);
      // Or a reader would take it for the beginning of a mark.
      if (byte === 0xff) this.byte(0);
      this.holds -= 8;
    }
    this.held &= (1 << this.holds) - 1;
  }

  /** Fills the last byte up. */
  end(): void {
    if (this.holds) this.bits(0x7f, 8 - this.holds);
  }

  get done(): Uint8Array {
    return this.bytes.slice(0, this.size);
  }
}

const word = (value: number): number[] => [value >> 8, value & 0xff];
const mark = (sign: number, content: readonly number[]): number[] => [0xff, sign, ...word(content.length + 2), ...content];

/** What the quick way below leaves each part of a row larger by. */
const LEFT_OVER = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.5411961, 0.275899379];

/** One row or column of a block, turned into waves: the way of Arai, Agui and Nakajima. */
const waves = (block: Float32Array, at: number, step: number): void => {
  // Written out, because it runs twice for every eight points of a picture.
  const s07 = block[at] + block[at + 7 * step];
  const d07 = block[at] - block[at + 7 * step];
  const s16 = block[at + step] + block[at + 6 * step];
  const d16 = block[at + step] - block[at + 6 * step];
  const s25 = block[at + 2 * step] + block[at + 5 * step];
  const d25 = block[at + 2 * step] - block[at + 5 * step];
  const s34 = block[at + 3 * step] + block[at + 4 * step];
  const d34 = block[at + 3 * step] - block[at + 4 * step];
  const s0734 = s07 + s34;
  const d0734 = s07 - s34;
  const s1625 = s16 + s25;
  const d1625 = s16 - s25;
  block[at] = s0734 + s1625;
  block[at + 4 * step] = s0734 - s1625;
  const even = (d1625 + d0734) * 0.707106781;
  block[at + 2 * step] = d0734 + even;
  block[at + 6 * step] = d0734 - even;

  const shared = (d34 + d25 - d16 - d07) * 0.382683433;
  const low = 0.5411961 * (d34 + d25) + shared;
  const high = 1.306562965 * (d16 + d07) + shared;
  const middle = (d25 + d16) * 0.707106781;
  const over = d07 + middle;
  const under = d07 - middle;
  block[at + 5 * step] = under + low;
  block[at + 3 * step] = under - low;
  block[at + step] = over + high;
  block[at + 7 * step] = over - high;
};

/** How many bits a number takes, its sign left aside. */
const lengthOf = (value: number): number => 32 - Math.clz32(Math.abs(value));

const writeNumber = (out: Output, value: number, length: number): void => {
  if (length) out.bits(value < 0 ? value + (1 << length) - 1 : value, length);
};

const writeBlock = (out: Output, block: Int16Array, before: number): void => {
  const step = block[0] - before;
  const length = lengthOf(step);
  out.bits(DC_CODES.code[length], DC_CODES.length[length]);
  writeNumber(out, step, length);
  let last = 63;
  while (last > 0 && !block[last]) last -= 1;
  let zeros = 0;
  for (let i = 1; i <= last; i += 1) {
    if (!block[i]) {
      zeros += 1;
      continue;
    }
    for (; zeros > 15; zeros -= 16) out.bits(AC_CODES.code[0xf0], AC_CODES.length[0xf0]);
    const own = lengthOf(block[i]);
    const code = (zeros << 4) | own;
    out.bits(AC_CODES.code[code], AC_CODES.length[code]);
    writeNumber(out, block[i], own);
    zeros = 0;
  }
  if (last < 63) out.bits(AC_CODES.code[0], AC_CODES.length[0]);
};

/** `samples` has the components of each point one after the other, and the points row by row. */
export const encodeJpeg = (samples: Uint8Array | Uint8ClampedArray, { width, height }: Size, components: 1 | 4, quality: number): Uint8Array => {
  const coarseness = coarsenessAt(quality);
  const out = new Output();
  const each = Array.from({ length: components }, (_, i) => i + 1);
  out.all([0xff, 0xd8]);
  // Says of four components that they are inks as they are, and not turned into anything else first.
  if (components === 4) out.all(mark(0xee, [0x41, 0x64, 0x6f, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 0]));
  out.all(mark(0xdb, [0, ...ZIGZAG.map(at => coarseness[at])]));
  out.all(mark(0xc0, [8, ...word(height), ...word(width), components, ...each.flatMap(id => [id, 0x11, 0])]));
  out.all(mark(0xc4, [0x00, ...DC.counts, ...DC.values]));
  out.all(mark(0xc4, [0x10, ...AC.counts, ...AC.values]));
  out.all(mark(0xda, [components, ...each.flatMap(id => [id, 0]), 0, 63, 0]));

  const divide = Float32Array.from(ZIGZAG, at => 1 / (coarseness[at] * LEFT_OVER[at >> 3] * LEFT_OVER[at & 7] * 8));
  const block = new Float32Array(64);
  const written = new Int16Array(64);
  const before = new Int32Array(components);
  for (let top = 0; top < height; top += 8) {
    for (let left = 0; left < width; left += 8) {
      for (let component = 0; component < components; component += 1) {
        for (let i = 0; i < 64; i += 1) {
          // Past the edge the last point goes on, so that no edge is seen inside the picture.
          const x = Math.min(left + (i & 7), width - 1);
          const y = Math.min(top + (i >> 3), height - 1);
          block[i] = samples[(y * width + x) * components + component] - 128;
        }
        for (let i = 0; i < 8; i += 1) waves(block, i * 8, 1);
        for (let i = 0; i < 8; i += 1) waves(block, i, 8);
        for (let i = 0; i < 64; i += 1) written[i] = Math.round(block[ZIGZAG[i]] * divide[i]);
        writeBlock(out, written, before[component]);
        before[component] = written[0];
      }
    }
  }
  out.end();
  out.all([0xff, 0xd9]);
  return out.done;
};
