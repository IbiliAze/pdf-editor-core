////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, type Page } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { levelBox, pictureTurnedBack, turnedBack, type Drawn } from './drawn';
import type { Picture, Quarter } from './picture';
import { frameOn } from './recognised';
////////////////////////////////////////////////////////////////////////////////////////??

const drawnIn = (rows: string[]): Picture => ({
  width: rows[0].length,
  height: rows.length,
  grey: Uint8Array.from([...rows.join('')].map(c => c.charCodeAt(0))),
});
const shown = ({ width, height, grey }: Picture): string[] =>
  Array.from({ length: height }, (_, y) => String.fromCharCode(...grey.subarray(y * width, (y + 1) * width)));

describe('a picture that is turned back', () => {
  const picture = drawnIn(['ab.', 'cde']);

  it.each<[Quarter, string[]]>([
    [0, ['ab.', 'cde']],
    [90, ['.e', 'bd', 'ac']],
    [180, ['edc', '.ba']],
    [270, ['ca', 'db', 'e.']],
  ])('by %i degrees goes anticlockwise', (by, rows) => {
    expect(shown(pictureTurnedBack(picture, by))).toEqual(rows);
  });

  it.each<[Quarter, object]>([
    [0, { left: 1, top: 0, right: 2, bottom: 1 }],
    [90, { left: 0, top: 1, right: 1, bottom: 2 }],
    [180, { left: 1, top: 1, right: 2, bottom: 2 }],
    [270, { left: 1, top: 1, right: 2, bottom: 2 }],
  ])('by %i degrees takes the box around the b with it', (by, box) => {
    expect(levelBox({ left: 1, top: 0, right: 2, bottom: 1 }, picture, by)).toEqual(box);
  });
});

describe('a drawing that is turned back', () => {
  const [page] = blankPages(1, { width: 100, height: 200 });
  const drawn: Drawn = {
    picture: { width: 420, height: 240, grey: new Uint8Array(420 * 240) },
    turn: 90,
    lean: 2,
    width: 100,
    height: 200,
    scale: 0.5,
    left: -3,
    top: -1,
  };
  // Its file has it 200 wide and 100 high.
  const turnedPage: Page = { ...page, rotation: 90 };
  const placeOf = ({ scale, left, top, ...hold }: Drawn, x: number, y: number) => {
    const { angle, du, dv } = frameOn(turnedPage, hold);
    return framePoint({ angle }, x * scale + left + du, y * scale + top + dv);
  };

  it.each<Quarter>([0, 90, 180, 270])('has every point at the same place of the page, at %i degrees', by => {
    const back = turnedBack(drawn, by);
    expect(back.turn).toBe((90 - by + 360) % 360);
    const { left: x, top: y } = levelBox({ left: 120, top: 30, right: 120, bottom: 30 }, drawn.picture, by);
    const [was, is] = [placeOf(drawn, 120, 30), placeOf(back, x, y)];
    expect(is.x).toBeCloseTo(was.x, 6);
    expect(is.y).toBeCloseTo(was.y, 6);
  });
});
