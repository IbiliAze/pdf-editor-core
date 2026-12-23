//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { filledIn, flatness, greyOf, paletteOf, predicted, rgbOf, type Pixels } from './pixels';
////////////////////////////////////////////////////////////////////////////////////////??

const of = (width: number, height: number, at: (x: number, y: number) => number[]): Pixels => ({
  width,
  height,
  data: Uint8ClampedArray.from(Array.from({ length: width * height }, (_, i) => at(i % width, Math.floor(i / width))).flat()),
});

/** Undoes a PNG's rows as a reader of PDFs does. */
const unpredicted = (rows: Uint8Array, row: number, components: number): number[] => {
  const out: number[] = [];
  for (let at = 0, y = 0; at < rows.length; at += row + 1, y += 1) {
    for (let i = 0; i < row; i += 1) {
      const [left, up, corner] = [
        i >= components ? out[y * row + i - components] : 0,
        y ? out[(y - 1) * row + i] : 0,
        y && i >= components ? out[(y - 1) * row + i - components] : 0,
      ];
      const p = left + up - corner;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][rows[at]];
      out.push((rows[at + 1 + i] + guess) & 0xff);
    }
  }
  return out;
};

const lively = of(50, 40, (x, y) => [(x * 7 + y * y) % 256, (x * y) % 256, (y * 5) % 256, 255]);

it('gives the grey and the three colours of each point', () => {
  const two = of(2, 1, x => [x + 1, x + 10, x + 20, 255]);
  expect([...greyOf(two)]).toEqual([1, 2]);
  expect([...rgbOf(two)]).toEqual([1, 10, 20, 2, 11, 21]);
});

it('knows a drawing from a photograph', () => {
  expect(flatness(of(20, 20, x => [x < 10 ? 0 : 255, 0, 0, 255]))).toBeGreaterThan(0.9);
  expect(flatness(lively)).toBeLessThan(0.1);
  expect(flatness(of(1, 5, () => [0, 0, 0, 255]))).toBe(0);
});

it('counts the colours when there are few enough of them', () => {
  const palette = paletteOf(of(4, 1, x => [x % 2 ? 255 : 0, 0, 9, 255]));
  expect([...palette!.colours]).toEqual([0, 0, 9, 255, 0, 9]);
  expect([...palette!.indices]).toEqual([0, 1, 0, 1]);
  expect(paletteOf(lively)).toBeNull();
});

it.each([
  [1, greyOf(lively)],
  [3, rgbOf(lively)],
])('writes rows by what is around them, which come back as they were, for %i to a point', (components, samples) => {
  const rows = predicted(samples, lively, components);
  expect(rows).toHaveLength((50 * components + 1) * 40);
  expect(new Set(Array.from({ length: 40 }, (_, y) => rows[y * (50 * components + 1)])).size).toBeGreaterThan(1);
  expect(unpredicted(rows, 50 * components, components)).toEqual([...samples]);
});

it('gives what nobody sees a colour that is near it', () => {
  const holes = of(4, 3, (x, y) => (y === 1 || x === 0 || x === 3 ? [0, 0, 0, 0] : [x * 50, 7, 7, 1]));
  const { data } = filledIn(holes);
  const reds = Array.from({ length: 12 }, (_, i) => data[i * 4]);
  expect(reds).toEqual([50, 50, 100, 100, 100, 100, 100, 100, 50, 50, 100, 100]);
  expect(filledIn(of(2, 1, () => [0, 0, 0, 0])).data[0]).toBe(255);
});
