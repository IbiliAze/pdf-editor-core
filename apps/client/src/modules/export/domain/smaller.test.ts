//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LEVELS, sizeFor, sizeInWords } from './smaller';
////////////////////////////////////////////////////////////////////////////////////////??

describe('how large a picture is kept', () => {
  const inch = { width: 72, height: 72 };

  it('is by its size on the page', () => {
    expect(sizeFor({ width: 600, height: 600 }, inch, LEVELS.medium)).toEqual({ width: 150, height: 150 });
    expect(sizeFor({ width: 600, height: 600 }, { width: 288, height: 288 }, LEVELS.medium)).toEqual({ width: 600, height: 600 });
  });

  it('is by the side that is shown the finest, when it is pulled out of shape', () => {
    expect(sizeFor({ width: 600, height: 600 }, { width: 72, height: 144 }, LEVELS.medium)).toEqual({ width: 300, height: 300 });
  });

  it('is what it was when there is little to win', () => {
    expect(sizeFor({ width: 180, height: 180 }, inch, LEVELS.medium)).toEqual({ width: 180, height: 180 });
    expect(sizeFor({ width: 10, height: 1000 }, { width: 0.1, height: 1 }, LEVELS.strong)).toEqual({ width: 1, height: 13 });
  });
});

it.each([
  [0, '0 bytes'],
  [950, '950 bytes'],
  [6_543, '7 KB'],
  [999_600, '1.0 MB'],
  [4_120_000, '4.1 MB'],
  [12_649_000, '12.6 MB'],
  [123_400_000, '123 MB'],
])('tells %i bytes as %s', (bytes, words) => {
  expect(sizeInWords(bytes)).toBe(words);
});
