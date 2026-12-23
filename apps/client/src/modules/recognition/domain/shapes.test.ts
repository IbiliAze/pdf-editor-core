//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { shapesIn } from './shapes';
////////////////////////////////////////////////////////////////////////////////////////??

const shapes = (...rows: string[]) => shapesIn({ left: 0, top: 0, right: rows[0].length, bottom: rows.length }, (x, y) => rows[y][x] === '#');

describe('ink that hangs together', () => {
  it('is one shape, from its left edge to its right', () => {
    expect(shapes('.##..#', '.#...#', '.##..#')).toEqual([
      { left: 1, right: 3, ink: 5 },
      { left: 5, right: 6, ink: 3 },
    ]);
  });

  it('hangs together over a corner too', () => {
    expect(shapes('#..', '.#.', '..#')).toEqual([{ left: 0, right: 3, ink: 3 }]);
  });

  it('is one when two shapes meet further down, or three', () => {
    expect(shapes('#.#', '#.#', '###')).toEqual([{ left: 0, right: 3, ink: 7 }]);
    expect(shapes('#.#.#', '#.#.#', '#####')).toEqual([{ left: 0, right: 5, ink: 11 }]);
    expect(shapes('..#.#', '#.###', '###..')).toEqual([{ left: 0, right: 5, ink: 9 }]);
    expect(shapes('#...#', '#.#.#', '#####', '..#..')).toHaveLength(1);
  });

  it('is nothing where there is no ink', () => {
    expect(shapes('...', '...')).toEqual([]);
  });
});
