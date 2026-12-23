//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rules } from './rules';
////////////////////////////////////////////////////////////////////////////////////////??

/** A table that is drawn with lines on all sides of its cells: where they run, from the left and from the top. */
export interface Grid {
  xs: number[];
  ys: number[];
}

/** Lines this near are one that was drawn twice, or meet though they were not drawn to the end. */
const NEAR = 3;
/** A plan has more lines than any table, and to see which of them meet would take long. */
const MOST_LINES = 2000;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  xs: number[];
  ys: number[];
}

const touch = (a: Box, b: Box): boolean => a.left <= b.right + NEAR && b.left <= a.right + NEAR && a.top <= b.bottom + NEAR && b.top <= a.bottom + NEAR;

const united = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  right: Math.max(a.right, b.right),
  top: Math.min(a.top, b.top),
  bottom: Math.max(a.bottom, b.bottom),
  xs: [...a.xs, ...b.xs],
  ys: [...a.ys, ...b.ys],
});

const apart = (values: readonly number[]): number[] =>
  values.toSorted((a, b) => a - b).reduce<number[]>((all, value) => (all.length && value - all[all.length - 1] <= NEAR ? all : [...all, value]), []);

/** The grids of a page: lines that meet, with two columns at the least. */
export const gridsIn = ({ across, down }: Rules): Grid[] => {
  if (!down.length || across.length + down.length > MOST_LINES) return [];
  const boxes: Box[] = [];
  const lines: Box[] = [
    ...across.map(({ y, from, to }) => ({ left: from, right: to, top: y, bottom: y, xs: [], ys: [y] })),
    ...down.map(({ x, from, to }) => ({ left: x, right: x, top: from, bottom: to, xs: [x], ys: [] })),
  ];
  for (const line of lines) {
    let whole = line;
    for (let i = boxes.length - 1; i >= 0; i -= 1) if (touch(boxes[i], whole)) whole = united(whole, boxes.splice(i, 1)[0]);
    boxes.push(whole);
  }
  return boxes
    .map(({ xs, ys }) => ({ xs: apart(xs), ys: apart(ys) }))
    .filter(({ xs, ys }) => xs.length > 2 && ys.length > 1)
    .sort((a, b) => a.ys[0] - b.ys[0]);
};
