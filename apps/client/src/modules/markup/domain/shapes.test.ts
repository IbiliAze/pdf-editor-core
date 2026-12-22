//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { constrained, isDirected } from './shapes';
////////////////////////////////////////////////////////////////////////////////////////??

const FROM = { x: 100, y: 100 };

describe('drawing with Shift held', () => {
  it('makes a box a square, towards the pointer', () => {
    expect(constrained(FROM, { x: 130, y: 110 }, 'rect')).toEqual({ x: 130, y: 130 });
    expect(constrained(FROM, { x: 60, y: 90 }, 'ellipse')).toEqual({ x: 60, y: 60 });
    expect(constrained(FROM, { x: 100, y: 140 }, 'rect')).toEqual({ x: 140, y: 140 });
    expect(constrained(FROM, { x: 140, y: 100 }, 'rect')).toEqual({ x: 140, y: 140 });
  });

  it('keeps a line to a multiple of 45 degrees, and as long as it was', () => {
    const level = constrained(FROM, { x: 200, y: 108 }, 'line');
    expect(level.y).toBeCloseTo(100);
    expect(level.x).toBeCloseTo(100 + Math.hypot(100, 8));
    const slanted = constrained(FROM, { x: 150, y: 60 }, 'arrow');
    expect(slanted.x - 100).toBeCloseTo(100 - slanted.y);
  });

  it('knows which shapes have a beginning and an end', () => {
    expect((['rect', 'ellipse', 'line', 'arrow'] as const).map(isDirected)).toEqual([false, false, true, true]);
  });
});
