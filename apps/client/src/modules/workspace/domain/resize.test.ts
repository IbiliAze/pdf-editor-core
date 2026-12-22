//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { resizedRect } from './resize';
////////////////////////////////////////////////////////////////////////////////////////??

const BOX = { x: 100, y: 100, w: 80, h: 40 };

describe('resizedRect', () => {
  it('moves the edges that the handle holds and leaves the others', () => {
    expect(resizedRect(BOX, 'se', 10, 20, false)).toEqual({ x: 100, y: 100, w: 90, h: 60 });
    expect(resizedRect(BOX, 'nw', 10, 20, false)).toEqual({ x: 110, y: 120, w: 70, h: 20 });
    expect(resizedRect(BOX, 'e', 10, 20, false)).toEqual({ x: 100, y: 100, w: 90, h: 40 });
  });

  it('never makes a box too small to take hold of again', () => {
    expect(resizedRect(BOX, 'se', -500, -500, false)).toEqual({ x: 100, y: 100, w: 8, h: 8 });
    expect(resizedRect(BOX, 'nw', 500, 500, false)).toEqual({ x: 172, y: 132, w: 8, h: 8 });
  });

  it('lets a level line stay level while its end is dragged', () => {
    expect(resizedRect({ ...BOX, h: 0 }, 'e', 10, 0, false)).toMatchObject({ w: 90, h: 0 });
  });

  it('keeps the proportions at a corner, and the corner across from it in place', () => {
    expect(resizedRect(BOX, 'se', 40, 0, true)).toEqual({ x: 100, y: 100, w: 120, h: 60 });
    expect(resizedRect(BOX, 'ne', 40, 0, true)).toEqual({ x: 100, y: 80, w: 120, h: 60 });
    expect(resizedRect(BOX, 'e', 40, 0, true)).toEqual({ x: 100, y: 100, w: 120, h: 40 });
  });
});
