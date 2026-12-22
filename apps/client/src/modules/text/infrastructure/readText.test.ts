////////////////////////////////////////////////////////////////////////////////////?INFRA
import { extractRawItems } from './readText';
////////////////////////////////////////////////////////////////////////////////////////??

const item = (over: object) => ({ str: 'word', transform: [10, 0, 0, 10, 5, 5], width: 20, height: 10, fontName: 'f1', hasEOL: false, ...over });

const pageWith = (items: object[], over: object = {}) =>
  ({
    getOperatorList: async () => ({}),
    getTextContent: async () => ({ items, styles: { f1: { ascent: 0.9, descent: -0.21, fontFamily: 'serif' } } }),
    commonObjs: { get: () => ({ name: 'ABCDEF+Georgia-Bold' }) },
    ...over,
  }) as never;

describe('reading the text of a page', () => {
  it('keeps the name of the font, and how far it reaches above and below', async () => {
    expect(await extractRawItems(pageWith([item({})]))).toMatchObject([
      { str: 'word', fontHeight: 10, ascent: 0.9, descent: 0.21, realName: 'ABCDEF+Georgia-Bold', font: { family: 'Tinos', bold: true } },
    ]);
  });

  it('leaves out what cannot be seen or changed', async () => {
    const items = [
      { type: 'beginMarkedContent' },
      item({ str: '   ' }),
      item({ width: 0 }),
      item({ vertical: true }),
      item({ height: 0, transform: [0, 0, 0, 0, 1, 1] }),
    ];
    expect(await extractRawItems(pageWith(items))).toEqual([]);
  });

  it('works the size out when pdf.js does not say it', async () => {
    expect(await extractRawItems(pageWith([item({ height: 0, transform: [12, 0, 0, 12, 5, 5] })]))).toMatchObject([{ fontHeight: 12 }]);
  });

  it('goes by the kind of font when its name cannot be had', async () => {
    const nameless = pageWith([item({}), item({ fontName: 'f2' })], {
      getOperatorList: () => Promise.reject(new Error('damaged')),
      commonObjs: {
        get: () => {
          throw new Error('not resolved yet');
        },
      },
    });
    expect(await extractRawItems(nameless)).toMatchObject([
      { realName: '', font: { family: 'Tinos' } },
      { realName: '', font: { family: 'Arimo' }, ascent: 0.8, descent: 0.2 },
    ]);
  });
});
