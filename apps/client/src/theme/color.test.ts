////////////////////////////////////////////////////////////////////////////////////?THEME
import { composite, contrast, luminance, over, parseHex, rgba, toHex } from './color';
////////////////////////////////////////////////////////////////////////////////////////??

describe('colour arithmetic', () => {
  it('reads #RRGGBB as opaque and #RRGGBBAA at its opacity, in either case', () => {
    expect(parseHex('#FF8000')).toEqual({ rgb: [255, 128, 0], alpha: 1 });
    expect(parseHex('#ff800080')).toEqual({ rgb: [255, 128, 0], alpha: 128 / 255 });
  });

  it('refuses anything that is not a six- or eight-digit hex colour', () => {
    for (const bad of ['#FFF', 'FF8000', '#FF80001', '#GG8000', 'rgb(0 0 0)']) {
      expect(() => parseHex(bad)).toThrow(`${bad} is not a #RRGGBB or #RRGGBBAA colour`);
    }
  });

  it('paints a see-through colour over its ground as a browser does', () => {
    expect(toHex([255, 127.6, 0])).toBe('#FF8000');
    expect(over('#00000080', '#FFFFFF')).toBe('#7F7F7F');
    expect(composite('#000000', 0.25, '#FFFFFF')).toBe('#BFBFBF');
    expect(rgba('#FF8000', 0.125)).toBe('rgb(255 128 0 / 12.5%)');
  });

  it('measures contrast either way round, black on white at 21:1', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21);
    expect(contrast('#777777', '#777777')).toBe(1);
  });

  it('will not measure the luminance of a see-through colour, which depends on what is under it', () => {
    expect(() => luminance('#00000080')).toThrow('#00000080 is see-through: measure it over its ground');
    expect(luminance(over('#00000080', '#FFFFFF'))).toBeGreaterThan(0);
  });
});
