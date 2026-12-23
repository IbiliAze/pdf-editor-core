////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { extractRawItems } from './readText';
////////////////////////////////////////////////////////////////////////////////////////??

/** The text of a page in a document without layers. */
const read = (page: never) => extractRawItems(page, { getOptionalContentConfig: async () => ({ isVisible: () => true }) } as never);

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
    expect(await read(pageWith([item({})]))).toMatchObject([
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
    expect(await read(pageWith(items))).toEqual([]);
  });

  it('works the size out when pdf.js does not say it', async () => {
    expect(await read(pageWith([item({ height: 0, transform: [12, 0, 0, 12, 5, 5] })]))).toMatchObject([{ fontHeight: 12 }]);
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
    expect(await read(nameless)).toMatchObject([
      { realName: '', font: { family: 'Tinos' } },
      { realName: '', font: { family: 'Arimo' }, ascent: 0.8, descent: 0.2 },
    ]);
  });

  it('waits for the fonts of the page, which pdf.js brings after it has told how the page is drawn', async () => {
    const { OPS } = pdfjsLib;
    let isHere = false;
    const waiting: (() => void)[] = [];
    const late = pageWith([item({ str: 'il', width: 7 })], {
      getOperatorList: async () => {
        setTimeout(() => {
          isHere = true;
          for (const go of waiting) go();
        }, 20);
        return {
          fnArray: [OPS.dependency, OPS.beginText, OPS.setTextMatrix, OPS.setFont, OPS.showText],
          argsArray: [
            // A picture is waited for by whoever draws it.
            ['g_f1', 'img_1'],
            null,
            [1, 0, 0, 1, 5, 5],
            ['g_f1', 10],
            [
              [
                { unicode: 'i', width: 300, isSpace: false },
                { unicode: 'l', width: 400, isSpace: false },
              ],
            ],
          ],
        };
      },
      commonObjs: {
        get: (_id: string, callback?: () => void) => {
          if (callback) {
            if (isHere) callback();
            else waiting.push(callback);
            return null;
          }
          if (!isHere) throw new Error('not resolved yet');
          return { name: 'ABCDEF+Georgia-Bold' };
        },
      },
    });
    const [{ realName, edges }] = await read(late);
    expect(realName).toBe('ABCDEF+Georgia-Bold');
    expect(edges?.flat().map(Math.round)).toEqual([0, 3, 3, 7]);
  });

  it('does not wait for ever for a font that never comes', async () => {
    vi.useFakeTimers();
    const page = pageWith([item({})], {
      getOperatorList: async () => ({ fnArray: [pdfjsLib.OPS.dependency], argsArray: [['g_f1']] }),
    });
    const items = read(page);
    await vi.runAllTimersAsync();
    expect(await items).toHaveLength(1);
    vi.useRealTimers();
  });
});
