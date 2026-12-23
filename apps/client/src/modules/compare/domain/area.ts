/** The outline of a painted area, by its corners. */
export interface Area {
  outlines: Float64Array[];
  isEvenOdd: boolean;
  /** Around all of it: left, foot, right, top. */
  bounds: readonly [number, number, number, number];
}

type Move = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

/** A bent line is taken for so many straight ones. */
const BENDS = 6;

/** The outlines of a path, as they are on the page. `steps` is what is done, and `at` where, both as pdf.js hands them to its canvas. */
export const outlinesOf = (
  steps: readonly number[],
  at: ArrayLike<number>,
  names: { rectangle: number; moveTo: number; lineTo: number; curveTo: number; curveTo2: number; curveTo3: number; closePath: number },
  [a, b, c, d, e, f]: Move,
): Float64Array[] => {
  const outlines: number[][] = [];
  let [x, y, j] = [0, 0, 0];
  const go = (toX: number, toY: number): void => {
    [x, y] = [toX, toY];
    outlines.at(-1)?.push(a * x + c * y + e, b * x + d * y + f);
  };
  const bend = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void => {
    const [x0, y0] = [x, y];
    for (let n = 1; n <= BENDS; n += 1) {
      const [t, s] = [n / BENDS, 1 - n / BENDS];
      const [p, q, r, u] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
      go(p * x0 + q * x1 + r * x2 + u * x3, p * y0 + q * y1 + r * y2 + u * y3);
    }
  };
  for (const step of steps) {
    if (step === names.rectangle) {
      const [left, foot, w, h] = [at[j], at[j + 1], at[j + 2], at[j + 3]];
      j += 4;
      outlines.push([]);
      go(left, foot);
      go(left + w, foot);
      go(left + w, foot + h);
      go(left, foot + h);
      [x, y] = [left, foot];
    } else if (step === names.moveTo) {
      outlines.push([]);
      go(at[j], at[j + 1]);
      j += 2;
    } else if (step === names.lineTo) {
      go(at[j], at[j + 1]);
      j += 2;
    } else if (step === names.curveTo) {
      bend(at[j], at[j + 1], at[j + 2], at[j + 3], at[j + 4], at[j + 5]);
      j += 6;
    } else if (step === names.curveTo2) {
      bend(x, y, at[j], at[j + 1], at[j + 2], at[j + 3]);
      j += 4;
    } else if (step === names.curveTo3) {
      bend(at[j], at[j + 1], at[j + 2], at[j + 3], at[j + 2], at[j + 3]);
      j += 4;
    }
  }
  return outlines.filter(({ length }) => length >= 6).map(outline => Float64Array.from(outline));
};

export const areaOf = (outlines: Float64Array[], isEvenOdd = false): Area => {
  const bounds: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const outline of outlines) {
    for (let i = 0; i < outline.length; i += 2) {
      bounds[0] = Math.min(bounds[0], outline[i]);
      bounds[1] = Math.min(bounds[1], outline[i + 1]);
      bounds[2] = Math.max(bounds[2], outline[i]);
      bounds[3] = Math.max(bounds[3], outline[i + 1]);
    }
  }
  return { outlines, isEvenOdd, bounds };
};

/** Whether a point is painted: the inside of a frame is not, though the frame is around it. */
export const isInside = ({ outlines, isEvenOdd, bounds }: Area, x: number, y: number): boolean => {
  if (x < bounds[0] || y < bounds[1] || x > bounds[2] || y > bounds[3]) return false;
  let turns = 0;
  for (const outline of outlines) {
    let [px, py] = [outline[outline.length - 2], outline[outline.length - 1]];
    for (let i = 0; i < outline.length; i += 2) {
      const [qx, qy] = [outline[i], outline[i + 1]];
      if (py <= y !== qy <= y && x < px + ((y - py) / (qy - py)) * (qx - px)) turns += isEvenOdd || qy > py ? 1 : -1;
      [px, py] = [qx, qy];
    }
  }
  return isEvenOdd ? turns % 2 !== 0 : turns !== 0;
};
