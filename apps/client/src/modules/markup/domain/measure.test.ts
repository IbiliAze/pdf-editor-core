//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AS_DRAWN, areaInWords, crossesSides, distanceInWords, layMeasure, measureInWords, sizeFor, type LengthUnit, type Scale } from './measure';
////////////////////////////////////////////////////////////////////////////////////////??

const at = (x: number, y: number) => ({ x, y });
const INCH = 72;
/** 1 inch on the page is so much. */
const inch = (real: number, realUnit: LengthUnit): Scale => ({ paper: 1, paperUnit: 'in', real, realUnit });
const SQUARE = [at(0, 0), at(INCH, 0), at(INCH, INCH), at(0, INCH)];

describe('a distance', () => {
  it.each([
    [inch(1, 'in'), '1.00 in'],
    [inch(25.4, 'mm'), '25.4 mm'],
    [inch(10, 'ft'), '10.00 ft'],
    [AS_DRAWN, '2.54 cm'],
    [{ paper: 1, paperUnit: 'cm', real: 2, realUnit: 'm' }, '5.08 m'],
    [{ paper: 25.4, paperUnit: 'mm', real: 1234.5, realUnit: 'm' }, '1,234.50 m'],
    [{ paper: 1, paperUnit: 'ft', real: 24, realUnit: 'ft' }, '2.00 ft'],
    [{ paper: 1, paperUnit: 'm', real: 1000, realUnit: 'mm' }, '25.4 mm'],
  ] as [Scale, string][])('of an inch is told by the scale %o', (scale, words) => {
    expect(distanceInWords(at(10, 20), at(10, 20 + INCH), scale)).toBe(words);
  });

  it('is as long at a slant, and does not become nothing when it is small', () => {
    expect(distanceInWords(at(0, 0), at(3 * INCH, 4 * INCH), inch(1, 'in'))).toBe('5.00 in');
    expect(distanceInWords(at(0, 0), at(INCH, 0), inch(0.0123, 'm'))).toBe('0.012 m');
  });
});

describe('an area', () => {
  it('goes by the square of the scale, whichever way round its corners were set', () => {
    expect(areaInWords(SQUARE, inch(1, 'in'))).toBe('1.00 in²');
    expect(areaInWords([...SQUARE].reverse(), inch(3, 'm'))).toBe('9.00 m²');
    expect(areaInWords([at(0, 0), at(INCH, 0), at(0, INCH)], inch(2, 'ft'))).toBe('2.00 ft²');
    // An L of three squares.
    const L = [at(0, 0), at(2, 0), at(2, 1), at(1, 1), at(1, 2), at(0, 2)].map(({ x, y }) => at(x * INCH, y * INCH));
    expect(areaInWords(L, inch(1, 'm'))).toBe('3.00 m²');
  });

  it('has no sides that cross', () => {
    expect(crossesSides([at(0, 0), at(10, 0), at(10, 10)], at(5, -5))).toBe(true);
    expect(crossesSides([at(0, 0), at(10, 0), at(10, 10)], at(0, 10))).toBe(false);
    // From a side to its own end is no crossing.
    expect(crossesSides([at(0, 0), at(10, 0)], at(5, 5))).toBe(false);
    expect(crossesSides([at(0, 0)], at(5, 5))).toBe(false);
  });
});

describe('what a measurement says', () => {
  const scale = inch(1, 'in');

  it('is its length or its area', () => {
    expect(measureInWords({ points: [at(0, 0), at(INCH, 0)] }, scale)).toBe('1.00 in');
    expect(measureInWords({ points: SQUARE }, scale)).toBe('1.00 in²');
  });

  it('is nothing before there is something to tell', () => {
    expect(measureInWords({ points: [at(1, 1), at(1, 1)] }, scale)).toBeNull();
    expect(measureInWords({ points: [at(1, 1)], open: true }, scale)).toBeNull();
    expect(measureInWords({ points: [at(0, 0), at(INCH, 0)], open: true }, scale)).toBeNull();
    expect(measureInWords({ points: [at(0, 0), at(INCH, 0), at(INCH, 0)], open: true }, scale)).toBeNull();
  });

  it('is the area so far while its corners are set, and nothing while the sides cross', () => {
    expect(measureInWords({ points: SQUARE, open: true }, scale)).toBe('1.00 in²');
    const [a, b, c, d] = SQUARE;
    expect(measureInWords({ points: [a, c, b, d], open: true }, scale)).toBeNull();
    // The side that closes it crosses another.
    expect(measureInWords({ points: [at(0, 0), at(10, 0), at(10, 10), at(-5, 10), at(5, -5)], open: true }, scale)).toBeNull();
  });
});

describe('how it is drawn', () => {
  const PAGE = { x: 0, y: 0, w: 400, h: 300 };
  const widthOf = (text: string, size: number) => (text.length * size) / 2;
  const lay = (points: { x: number; y: number }[], shown = PAGE) => layMeasure({ points, size: 10 }, '2.54 cm', widthOf, shown);
  const middle = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => ({ x: x + w / 2, y: y + h / 2 });

  it('puts the number over a level line, right of an upright one, and beside a slanting one', () => {
    const level = lay([at(100, 100), at(200, 100)]).label!;
    expect(middle(level.ground).x).toBeCloseTo(150);
    expect(level.ground.y + level.ground.h).toBeCloseTo(96.5);
    const upright = lay([at(100, 200), at(100, 100)]).label!;
    expect(upright.ground.x).toBeCloseTo(103.5);
    expect(middle(upright.ground).y).toBeCloseTo(150);
    const slanting = middle(lay([at(100, 100), at(200, 200)]).label!.ground);
    expect(slanting.x).toBeGreaterThan(150);
    expect(slanting.y).toBeLessThan(150);
    // The same whichever end came first.
    expect(lay([at(200, 200), at(100, 100)]).label).toEqual(lay([at(100, 100), at(200, 200)]).label);
  });

  it('goes to the other side where the page ends, and never over its edge', () => {
    expect(lay([at(100, 5), at(200, 5)]).label!.ground.y).toBeCloseTo(8.5);
    expect(lay([at(395, 100), at(395, 200)]).label!.ground.x).toBeLessThan(395 - 40);
    // The window of a page that was cropped is its edge.
    const { ground } = lay([at(100, 100), at(200, 100)], { x: 120, y: 95, w: 40, h: 10 }).label!;
    expect(ground.y + ground.h).toBeCloseTo(105);
  });

  it('puts strokes across the ends of a distance, and none on an area', () => {
    expect(lay([at(100, 100), at(200, 100)]).ends).toEqual([
      [at(100, 105.5), at(100, 94.5)],
      [at(200, 105.5), at(200, 94.5)],
    ]);
    expect(lay(SQUARE).ends).toEqual([]);
    expect(lay([at(5, 5), at(5, 5)]).ends).toEqual([]);
  });

  it('puts the number of an area inside of it, also of one that is bent round its middle', () => {
    expect(middle(lay(SQUARE.map(({ x, y }) => at(x + 100, y + 100))).label!.ground)).toEqual({ x: 136, y: 136 });
    // A U: its middle is in the gap, and the left arm is the wider one.
    const U = [at(100, 50), at(180, 50), at(180, 200), at(260, 200), at(260, 50), at(300, 50), at(300, 210), at(100, 210)];
    const { x } = middle(lay(U).label!.ground);
    expect(x).toBeGreaterThan(100);
    expect(x).toBeLessThan(180);
  });

  it('puts the number of a small area over it, or under it where the page begins', () => {
    const small = (y: number) => lay([at(100, y), at(130, y), at(130, y + 12), at(100, y + 12)]).label!.ground;
    expect(small(100).y + small(100).h).toBeCloseTo(96.5);
    expect(middle(small(100)).x).toBe(115);
    expect(small(5).y).toBeCloseTo(20.5);
    // Wide enough for its number, and not high enough.
    expect(lay([at(100, 100), at(300, 100), at(300, 112), at(100, 112)]).label!.ground.y).toBeLessThan(90);
  });

  it('has no number where there is none, and one that can be read on a large plan', () => {
    expect(layMeasure({ points: [at(1, 1), at(9, 9)], size: 10, open: true }, null, widthOf, PAGE)).toEqual({
      stroke: 1.4000000000000001,
      ends: [],
      label: null,
    });
    expect(sizeFor({ width: 595, height: 842 })).toBe(10);
    expect(sizeFor({ width: 3370, height: 2384 })).toBe(34);
  });
});
