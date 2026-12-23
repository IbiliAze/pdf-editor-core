//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { boxRound, cornersOf, isCovered } from './covers';
////////////////////////////////////////////////////////////////////////////////////////??

/** A row of words from 100 to 160 across and 90 to 100 down. One in it may be touched by a point across and by two down. */
const ROW = { x: 100, y: 90, w: 60, h: 10 };
const room = () => ({ across: 1, down: 2 });
const under = (...covers: Parameters<typeof isCovered>[1]): boolean => isCovered(cornersOf(ROW), covers, room);

describe('what lies over a box', () => {
  it('covers it once it reaches further over it than a touch, both ways', () => {
    expect(under()).toBe(false);
    expect(under({ x: 150, y: 80, w: 50, h: 40 })).toBe(true);
    expect(under({ x: 159.5, y: 80, w: 50, h: 40 })).toBe(false);
    expect(under({ x: 0, y: 80, w: 400, h: 12.1 })).toBe(true);
    expect(under({ x: 0, y: 80, w: 400, h: 12 })).toBe(false);
    expect(under({ x: 200, y: 80, w: 50, h: 40 })).toBe(false);
  });

  it('is taken together where it meets, in whatever order it is told', () => {
    const bands = [94, 93, 95].map(y => ({ x: 0, y, w: 400, h: 1 }));
    expect(under(...bands)).toBe(true);
    expect(under(...bands.slice(0, 2))).toBe(false);
    // The middle one is beside the row, so the two that are left do not meet.
    expect(under(bands[1], { ...bands[0], w: 50 }, bands[2])).toBe(false);
    // Two that lie on one another reach no further than one.
    expect(under({ x: 0, y: 80, w: 400, h: 11.5 }, { x: 0, y: 85, w: 400, h: 6.5 })).toBe(false);
  });

  it('is not taken together when it touches the box from both sides', () => {
    expect(under({ x: 0, y: 70, w: 400, h: 21.5 }, { x: 0, y: 98.5, w: 400, h: 30 })).toBe(false);
  });

  it('is measured in its own frame when it is turned, and only with what is turned like it', () => {
    // Turned by 90 degrees, u goes down the page and v against x: this is from 120 to 130 across and 80 to 120 down.
    const turned = { x: 80, y: -130, w: 40, h: 10, angle: 90 };
    expect(under(turned)).toBe(true);
    expect(under({ ...turned, y: -101.5 })).toBe(false);
    expect(under({ ...turned, y: -101.5 }, { x: 0, y: 80, w: 400, h: 11.5 })).toBe(false);
  });

  it('is told the box as it is seen from there', () => {
    const seen: number[][] = [];
    isCovered(cornersOf(ROW), [{ x: 0, y: 0, w: 1, h: 1, angle: 90 }], ({ w, h }) => {
      seen.push([w, h].map(Math.round));
      return room();
    });
    expect(seen).toEqual([[10, 60]]);
  });
});

it('puts a box round what is turned', () => {
  const { x, y, w, h } = boxRound(cornersOf({ x: 10, y: 0, w: 20, h: 5 }, 90));
  expect([x, y, w, h].map(one => Math.round(one) + 0)).toEqual([-5, 10, 5, 20]);
});
