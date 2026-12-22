//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { nextZoom, openingZoom, ZOOM_LEVELS } from './zoom';
////////////////////////////////////////////////////////////////////////////////////////??

describe('zoom', () => {
  it('goes to the next level, from between two as well, and stops at both ends', () => {
    expect([nextZoom(1, 1), nextZoom(1, -1), nextZoom(1.1, 1), nextZoom(1.1, -1)]).toEqual([1.25, 0.75, 1.25, 1]);
    expect(nextZoom(6, 1)).toBe(ZOOM_LEVELS.at(-1));
    expect(nextZoom(0.25, -1)).toBe(ZOOM_LEVELS[0]);
  });

  it('opens a page whole on a small screen and no larger than is comfortable on a large one', () => {
    expect(openingZoom(600, 360)).toBe(0.6);
    expect(openingZoom(600, 2000)).toBe(1.25);
    expect(openingZoom(2000, 360)).toBe(0.4);
  });
});
