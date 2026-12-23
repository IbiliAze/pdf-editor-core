//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { inRows, readAmong } from './readingOrder';
////////////////////////////////////////////////////////////////////////////////////////??

const box = (name: string, x: number, y: number, w = 100, h = 20) => ({ name, rect: { x, y, w, h } });
const names = (items: { name: string }[]) => items.map(({ name }) => name).join(' ');

describe('the order fields are read in', () => {
  it('goes row by row, and in a row from the left, also where a row is not quite level', () => {
    expect(names(inRows([box('d', 0, 60), box('b', 120, 2), box('a', 0, 5), box('c', 240, 0)]))).toBe('a b c d');
  });

  it('takes a tick box beside a taller field for the same row', () => {
    expect(names(inRows([box('field', 40, 0, 100, 60), box('tick', 0, 22, 12, 12)]))).toBe('tick field');
  });

  it('has an answer for a row that slopes', () => {
    expect(names(inRows([box('c', 0, 16), box('b', 100, 8), box('a', 200, 0)]))).toBe('b a c');
  });

  it('leaves the order alone that a form has already, whatever it is', () => {
    const there = [box('second column', 300, 0), box('first column', 0, 0), box('last', 0, 200)];
    expect(names(readAmong(there, []))).toBe('second column first column last');
    expect(names(readAmong(there, [box('new', 0, 30), box('newer', 300, 30)]))).toBe('second column newer first column new last');
  });

  it('puts what stands above everything first, and what stands beside a field behind that', () => {
    const there = [box('name', 0, 50), box('town', 0, 100)];
    expect(names(readAmong(there, [box('beside', 150, 52), box('title', 0, 0), box('under', 0, 150)]))).toBe('title name beside town under');
  });
});
