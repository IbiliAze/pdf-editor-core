////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cssFontFor, detectFont, FAMILIES, familyLabel, fontFileFor, standardFontFor } from './fontFamilies';
////////////////////////////////////////////////////////////////////////////////////////??

const STYLES = [false, true].flatMap(bold => [false, true].map(italic => ({ bold, italic })));

describe('the family that stands in for a font', () => {
  it.each([
    ['ABCDEF+TimesNewRomanPS-BoldItalicMT', '', { family: 'Tinos', bold: true, italic: true }],
    ['Calibri-Light', '', { family: 'Carlito', bold: false, italic: false }],
    ['Cambria', '', { family: 'Caladea', bold: false, italic: false }],
    ['CourierNewPSMT', '', { family: 'Cousine', bold: false, italic: false }],
    ['Arial-BoldMT', '', { family: 'Arimo', bold: true, italic: false }],
    ['Helvetica-Oblique', '', { family: 'Arimo', bold: false, italic: true }],
    ['OpenSans-SemiBold', '', { family: 'Open Sans', bold: true, italic: false }],
  ])('is found by the name %s', (name, hint, font) => {
    expect(detectFont(name, hint)).toEqual(font);
  });

  it.each([
    ['monospace', 'Cousine'],
    ['serif', 'Tinos'],
    ['sans-serif', 'Arimo'],
    ['', 'Arimo'],
  ])('is of the kind that pdf.js says when the name says nothing: %s', (hint, family) => {
    expect(detectFont('Unheard-Of', hint).family).toBe(family);
  });

  it('is the plain one for a font without a name', () => {
    expect(detectFont()).toEqual({ family: 'Arimo', bold: false, italic: false });
  });
});

describe('a family', () => {
  it('has a file for every style that is there to be fetched, unless readers have it already', () => {
    for (const family of FAMILIES)
      for (const style of STYLES) {
        const file = fontFileFor({ family, ...style });
        if (file) expect(existsSync(resolve(__dirname, '../../../../public', file.replace('/app/', ''))), file).toBe(true);
        else expect(['Helvetica', 'Times', 'Courier']).toContain(family);
      }
  });

  it('has a standard font for each style', () => {
    expect(STYLES.map(style => standardFontFor({ family: 'Times', ...style }))).toEqual(['Times-Roman', 'Times-Italic', 'Times-Bold', 'Times-BoldItalic']);
    expect(standardFontFor({ family: 'Arimo', bold: true })).toBe('Helvetica-Bold');
    expect(standardFontFor()).toBe('Helvetica');
    expect(fontFileFor()).toBeNull();
  });

  it('is written for the screen with a font that is always there behind it', () => {
    expect(cssFontFor({ family: 'Tinos', bold: true, italic: true })).toEqual({
      fontFamily: "'Tinos', 'Times New Roman', serif",
      fontWeight: 700,
      fontStyle: 'italic',
    });
    expect(cssFontFor()).toEqual({ fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 400, fontStyle: 'normal' });
  });

  it('says which common font it stands for', () => {
    expect(familyLabel('Carlito')).toBe('Carlito (Calibri)');
    expect(familyLabel('Wingdings' as never)).toBe('Wingdings');
  });
});
