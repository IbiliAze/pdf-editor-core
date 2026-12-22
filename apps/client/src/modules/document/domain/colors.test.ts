//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { clamp, clampInt, hexToRgb01, rgbToHex } from './colors';
////////////////////////////////////////////////////////////////////////////////////////??

describe('colours', () => {
  it('reads the long and the short way of writing one', () => {
    expect(hexToRgb01('#ff8000')).toEqual({ r: 1, g: 128 / 255, b: 0 });
    expect(hexToRgb01('#0f0')).toEqual({ r: 0, g: 1, b: 0 });
  });

  it('takes anything else for black', () => {
    for (const wrong of ['', 'red', '#zzzzzz']) expect(hexToRgb01(wrong)).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('writes one, and keeps each part in its range', () => {
    expect(rgbToHex({ r: 255, g: 127.6, b: 0 })).toBe('#ff8000');
    expect(rgbToHex({ r: 300, g: -4, b: 9 })).toBe('#ff0009');
  });

  it('keeps a number between two others', () => {
    expect([clamp(5, 0, 3), clamp(-5, 0, 3), clamp(1.5, 0, 3)]).toEqual([3, 0, 1.5]);
    expect([clampInt(1.6, 0, 3), clampInt(9, 0, 3)]).toEqual([2, 3]);
  });
});
