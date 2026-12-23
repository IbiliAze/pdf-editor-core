////////////////////////////////////////////////////////////////////////////////////??TEST
import { greyPictureOf, type Sheet } from '../../../test/scans';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { leanOf } from './lean';
////////////////////////////////////////////////////////////////////////////////////////??

const TEXT: Sheet = {
  size: [400, 300],
  lines: Array.from({ length: 14 }, (_, i) => ['The heron stood by the water until the boats came home', 40, 50 + i * 15, 11]),
};
const lean = (how: Partial<Sheet>): number => leanOf(greyPictureOf({ ...TEXT, ...how }, 100 / 72));

describe('how far the lines of a page lean', () => {
  it.each([0, 0.6, 1.7, -3.2, 5])('is seen at %f degrees', degrees => {
    expect(Math.abs(lean({ lean: degrees }) - degrees)).toBeLessThan(0.11);
  });

  it.each([90, 180, 270] as const)('is seen when the text is turned by %i', turn => {
    expect(Math.abs(lean({ turn, lean: 2.4 }) - 2.4)).toBeLessThan(0.11);
  });

  it('is seen on a sheet with two lines that lies on its side', () => {
    expect(Math.abs(lean({ lines: TEXT.lines.slice(0, 2), turn: 90, lean: 0.6 }) - 0.6)).toBeLessThan(0.11);
  });

  it('is nothing where there is no text, or too little of it', () => {
    expect(lean({ lines: [] })).toBe(0);
    expect(lean({ lines: [['.', 40, 50]], lean: 3 })).toBe(0);
  });

  it('is not guessed when they lean further than a sheet that was put on the glass in a hurry', () => {
    expect(lean({ lines: TEXT.lines.slice(0, 4), lean: 30 })).toBe(0);
  });
});
