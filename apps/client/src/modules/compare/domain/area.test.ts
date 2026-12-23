////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { describe, expect, it } from 'vitest';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { areaOf, isInside, outlinesOf } from './area';
////////////////////////////////////////////////////////////////////////////////////////??

const NAMES = { rectangle: 1, moveTo: 2, lineTo: 3, curveTo: 4, curveTo2: 5, curveTo3: 6, closePath: 7 };
const AS_IT_IS = [1, 0, 0, 1, 0, 0] as const;
/** Two squares, one in the other. The inner one goes the same way round as the outer, or the other way. */
const frame = (isSameWay: boolean) => [
  ...outlinesOf([1], [0, 0, 100, 100], NAMES, AS_IT_IS),
  ...outlinesOf([2, 3, 3, 3, 7], isSameWay ? [40, 40, 60, 40, 60, 60, 40, 60] : [40, 40, 40, 60, 60, 60, 60, 40], NAMES, AS_IT_IS),
];

describe('the outline of what is painted', () => {
  it('is put where the page has it, and a line without an inside is none', () => {
    const [box] = outlinesOf([1], [10, 20, 30, 40], NAMES, [2, 0, 0, 2, 5, 0]);
    expect([...box]).toEqual([25, 40, 85, 40, 85, 120, 25, 120]);
    expect(outlinesOf([2, 3, 7], [0, 0, 100, 100], NAMES, AS_IT_IS)).toEqual([]);
    expect(areaOf([box]).bounds).toEqual([25, 40, 85, 120]);
  });

  it('follows every kind of bent line', () => {
    // Half of a disc, above the line from (0, 0) to (100, 0).
    const bends: [number, number[]][] = [
      [NAMES.curveTo, [0, 66, 100, 66, 100, 0]],
      [NAMES.curveTo2, [100, 66, 100, 0]],
      [NAMES.curveTo3, [0, 66, 100, 0]],
    ];
    for (const [kind, at] of bends) {
      const area = areaOf(outlinesOf([NAMES.moveTo, kind], [0, 0, ...at], NAMES, AS_IT_IS));
      expect([isInside(area, 50, 15), isInside(area, 50, 60), isInside(area, 50, -1)]).toEqual([true, false, false]);
    }
  });

  it('has a hole when it goes round the other way, or when every second part is left out', () => {
    const inHole = (outlines: Float64Array[], isEvenOdd?: boolean) => isInside(areaOf(outlines, isEvenOdd), 50, 50);
    expect([inHole(frame(true)), inHole(frame(false)), inHole(frame(true), true)]).toEqual([true, false, false]);
    expect(isInside(areaOf(frame(false)), 20, 20)).toBe(true);
    expect(isInside(areaOf(frame(true), true), 20, 20)).toBe(true);
  });
});
