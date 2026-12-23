//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Size } from './smaller';
////////////////////////////////////////////////////////////////////////////////////////??

/** Points of a picture as a canvas has them: red, green, blue and how opaque it is. */
export interface Pixels extends Size {
  data: Uint8Array | Uint8ClampedArray;
}

/** The first of the three colours of each point, which is all of them in a grey picture. */
export const greyOf = ({ data, width, height }: Pixels): Uint8Array => {
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i += 1) grey[i] = data[i * 4];
  return grey;
};

export const rgbOf = ({ data, width, height }: Pixels): Uint8Array => {
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, at = 0; at < rgb.length; i += 4, at += 3) {
    rgb[at] = data[i];
    rgb[at + 1] = data[i + 1];
    rgb[at + 2] = data[i + 2];
  }
  return rgb;
};

/** How much of a picture is of one colour with what is left of it. A photograph has hardly any, a drawing is nearly all of that. */
export const flatness = ({ data, width, height }: Pixels): number => {
  let same = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 1; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (data[at] === data[at - 4] && data[at + 1] === data[at - 3] && data[at + 2] === data[at - 2]) same += 1;
    }
  }
  return width > 1 ? same / ((width - 1) * height) : 0;
};

export interface Palette {
  /** Red, green and blue of each colour, one after the other. */
  colours: Uint8Array;
  /** Which of them each point has. */
  indices: Uint8Array;
}

/** Its colours, when they are few enough to be counted with one byte. */
export const paletteOf = ({ data, width, height }: Pixels): Palette | null => {
  const seen = new Map<number, number>();
  const indices = new Uint8Array(width * height);
  for (let i = 0; i < indices.length; i += 1) {
    const colour = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
    let index = seen.get(colour);
    if (index === undefined) {
      if (seen.size === 256) return null;
      index = seen.size;
      seen.set(colour, index);
    }
    indices[i] = index;
  }
  return { colours: Uint8Array.from([...seen.keys()].flatMap(colour => [colour >> 16, (colour >> 8) & 0xff, colour & 0xff])), indices };
};

/** Every row as how it differs from what is around it, in whichever way of PNG's leaves the least: that packs far better. */
export const predicted = (samples: Uint8Array, { width, height }: Size, components: number): Uint8Array => {
  const row = width * components;
  const out = new Uint8Array((row + 1) * height);
  const tries = [0, 1, 2, 4].map(way => ({ way, bytes: new Uint8Array(row) }));
  for (let y = 0; y < height; y += 1) {
    const start = y * row;
    let least = { way: 0, bytes: tries[0].bytes, sum: Infinity };
    for (const { way, bytes } of tries) {
      let sum = 0;
      for (let i = 0; i < row && sum < least.sum; i += 1) {
        const left = i >= components ? samples[start + i - components] : 0;
        const up = y ? samples[start + i - row] : 0;
        const corner = y && i >= components ? samples[start + i - row - components] : 0;
        const guess = way === 0 ? 0 : way === 1 ? left : way === 2 ? up : nearest(left, up, corner);
        bytes[i] = samples[start + i] - guess;
        sum += bytes[i] < 128 ? bytes[i] : 256 - bytes[i];
      }
      if (sum < least.sum) least = { way, bytes, sum };
    }
    out[y * (row + 1)] = least.way;
    out.set(least.bytes, y * (row + 1) + 1);
  }
  return out;
};

const nearest = (left: number, up: number, corner: number): number => {
  const [byLeft, byUp, byCorner] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
  return byLeft <= byUp && byLeft <= byCorner ? left : byUp <= byCorner ? up : corner;
};

/** What nobody sees has no colour of its own. Without one that is near it, a JPEG would have a hard edge there, and a rim around what is seen. */
export const filledIn = ({ data, width, height }: Pixels): Pixels => {
  const filled = new Uint8ClampedArray(data);
  /** One row of the last colour seen from the left, and the same from above for a row that has none. */
  let above: readonly number[] = [255, 255, 255];
  for (let y = 0; y < height; y += 1) {
    let last: readonly number[] | null = null;
    let empty = 0;
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (data[at + 3] > 0) {
        const own = [data[at], data[at + 1], data[at + 2]];
        if (!last) for (let i = 1; i <= empty; i += 1) filled.set(own, at - i * 4);
        last = own;
      } else if (last) filled.set(last, at);
      else empty += 1;
    }
    if (!last) for (let x = 0; x < width; x += 1) filled.set(above, (y * width + x) * 4);
    else above = last;
  }
  return { data: filled, width, height };
};
