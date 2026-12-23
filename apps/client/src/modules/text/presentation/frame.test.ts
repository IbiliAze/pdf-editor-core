//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { frameBoxStyle } from './frame';
////////////////////////////////////////////////////////////////////////////////////////??

describe('a box along a line of text', () => {
  it('is where the line is, at the zoom', () => {
    expect(frameBoxStyle({ angle: 0 }, 10, 20, 2, 100, 12)).toEqual({ left: 20, top: 40, width: 200, height: 24 });
  });

  it('turns with a line that is at an angle, around the corner it starts from', () => {
    const { left, top, ...rest } = frameBoxStyle({ angle: 90 }, 10, -20, 2, 100, 12);
    expect(left).toBeCloseTo(40);
    expect(top).toBeCloseTo(20);
    expect(rest).toEqual({ width: 200, height: 24, transform: 'rotate(90deg)', transformOrigin: '0 0' });
  });
});
