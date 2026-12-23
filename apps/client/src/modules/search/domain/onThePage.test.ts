//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { BoxesOnPage } from './onThePage';
////////////////////////////////////////////////////////////////////////////////////////??

const at = (x: number, y: number, w = 40, h = 12) => ({ x, y, w, h });

describe('which box another lies over', () => {
  it('is none where nothing is, or where they only touch', () => {
    const boxes = new BoxesOnPage();
    expect(boxes.firstUnder(at(10, 10))).toBeUndefined();
    boxes.add(at(10, 10), 0);
    expect(boxes.firstUnder(at(50, 10))).toBeUndefined();
    expect(boxes.firstUnder(at(10, 300))).toBeUndefined();
  });

  it('is the lowest number of several, in whatever order they came', () => {
    const boxes = new BoxesOnPage();
    boxes.add(at(30, 10), 2);
    boxes.add(at(10, 10), 1);
    boxes.add(at(500, 10), 0);
    expect(boxes.firstUnder(at(25, 12))).toBe(1);
  });

  it('is found over the edge of a square, on either side of nought', () => {
    const boxes = new BoxesOnPage();
    boxes.add(at(-30, -8), 0);
    boxes.add(at(95, 195, 10, 10), 1);
    expect(boxes.firstUnder(at(5, 2))).toBe(0);
    expect(boxes.firstUnder(at(102, 202))).toBe(1);
  });

  it('is found where one of them is larger than any page', () => {
    const boxes = new BoxesOnPage();
    boxes.add(at(20, 20), 4);
    expect(boxes.firstUnder(at(-1e12, -1e12, 2e12, 2e12))).toBe(4);
    boxes.add(at(-1e12, -1e12, 2e12, 2e12), 3);
    expect(boxes.firstUnder(at(5000, 5000))).toBe(3);
    expect(boxes.firstUnder(at(20, 20))).toBe(3);
  });
});
