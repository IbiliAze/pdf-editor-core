//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { bookletSides, sheetsOf, type Side } from './sheets';
////////////////////////////////////////////////////////////////////////////////////////??

const A4 = { w: 595.28, h: 841.89 };
const LANDSCAPE = { w: 841.89, h: 595.28 };
const pages = (count: number, size = A4) => Array.from({ length: count }, () => size);
const numbers = (sides: Side[]) => sides.map(side => side.pages.map(({ page }) => page + 1));
const shape = ({ width, height }: Side) => (width > height ? 'landscape' : 'portrait');

describe('the order of a booklet', () => {
  // As the sheets come out of the printer: front, back, front, back. Nothing is a blank half.
  it.each([
    [
      1,
      [
        [null, 1],
        [null, null],
      ],
    ],
    [
      3,
      [
        [null, 1],
        [2, 3],
      ],
    ],
    [
      4,
      [
        [4, 1],
        [2, 3],
      ],
    ],
    [
      5,
      [
        [null, 1],
        [2, null],
        [null, 3],
        [4, 5],
      ],
    ],
    [
      8,
      [
        [8, 1],
        [2, 7],
        [6, 3],
        [4, 5],
      ],
    ],
    [
      13,
      [
        [null, 1],
        [2, null],
        [null, 3],
        [4, 13],
        [12, 5],
        [6, 11],
        [10, 7],
        [8, 9],
      ],
    ],
  ])('of %i pages', (count, sides) => {
    expect(bookletSides(count).map(halves => halves.map(index => (index === null ? null : index + 1)))).toEqual(sides);
  });

  it.each([3, 4, 5, 8, 13, 40])('has every one of %i pages once, and reads on when it is folded', count => {
    const sides = bookletSides(count);
    expect(sides.length % 2).toBe(0);
    const leaves: (number | null)[] = [];
    // Folded and laid in one another, the right half of each front and the left half of its back are one leaf.
    for (let i = 0; i < sides.length; i += 2) leaves.push(sides[i][1], sides[i + 1][0]);
    for (let i = sides.length - 2; i >= 0; i -= 2) leaves.push(sides[i + 1][1], sides[i][0]);
    expect(leaves.filter(index => index !== null)).toEqual(Array.from({ length: count }, (_, i) => i));
    // What is blank is at the end.
    expect(leaves.slice(count).every(index => index === null)).toBe(true);
  });
});

describe('pages on a sheet', () => {
  it('go on from left to right and from top to bottom, and the last sheet has what is left', () => {
    const sides = sheetsOf(pages(5), { layout: 4, paper: 'A4', frames: false });
    expect(numbers(sides)).toEqual([[1, 2, 3, 4], [5]]);
    const [first, second, third] = sides[0].pages;
    expect(second.x).toBeGreaterThan(first.x + first.w);
    expect(second.y).toBeCloseTo(first.y);
    expect(third.y).toBeGreaterThan(first.y + first.h);
    expect(sides[1].pages[0]).toMatchObject({ x: first.x, y: first.y });
  });

  it.each([
    [2, 'landscape', 'portrait'],
    [4, 'portrait', 'landscape'],
    [6, 'landscape', 'portrait'],
    [9, 'portrait', 'landscape'],
  ] as const)('are as large as they can be: %i of them on a sheet that is %s, or %s when they are wide', (layout, forTall, forWide) => {
    expect(shape(sheetsOf(pages(layout), { layout, paper: 'A4', frames: false })[0])).toBe(forTall);
    expect(shape(sheetsOf(pages(layout, LANDSCAPE), { layout, paper: 'A4', frames: false })[0])).toBe(forWide);
  });

  it.each([2, 4, 6, 9, 'booklet'] as const)('keep their shape, stay on the paper and do not touch, with %s of them and of any size', layout => {
    const sizes = [A4, LANDSCAPE, { w: 200, h: 900 }, { w: 60, h: 40 }, A4, { w: 612, h: 792 }, LANDSCAPE, { w: 1200, h: 1200 }, A4];
    for (const { width, height, pages: placed } of sheetsOf(sizes, { layout, paper: 'Letter', frames: true })) {
      expect([width, height].sort((a, b) => a - b)).toEqual([612, 792]);
      for (const [i, { page, x, y, w, h }] of placed.entries()) {
        expect(w / h).toBeCloseTo(sizes[page].w / sizes[page].h);
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(-0.001);
        expect(x + w).toBeLessThanOrEqual(width + 0.001);
        expect(y + h).toBeLessThanOrEqual(height + 0.001);
        for (const other of placed.slice(i + 1)) {
          const apart = other.x >= x + w - 0.001 || x >= other.x + other.w - 0.001 || other.y >= y + h - 0.001 || y >= other.y + other.h - 0.001;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it('are half as large in a booklet, one on either side of the fold', () => {
    const sides = sheetsOf(pages(8), { layout: 'booklet', paper: 'A4', frames: false });
    expect(numbers(sides)).toEqual([
      [8, 1],
      [2, 7],
      [6, 3],
      [4, 5],
    ]);
    const [front] = sides;
    expect([front.width, front.height]).toEqual([841.89, 595.28]);
    const [left, right] = front.pages;
    expect(left.x + left.w).toBeCloseTo(841.89 / 2, 0);
    expect(right.x).toBeCloseTo(841.89 / 2, 0);
    expect(right.h).toBeCloseTo(595.28, 0);
  });

  it('leave the back of a leaf blank where a booklet has no page for it', () => {
    const sides = sheetsOf(pages(1), { layout: 'booklet', paper: 'A4', frames: false });
    expect(numbers(sides)).toEqual([[1], []]);
    expect(sides[0].pages[0].x).toBeGreaterThan(400);
  });
});
