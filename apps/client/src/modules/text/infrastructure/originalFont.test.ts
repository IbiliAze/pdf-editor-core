////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line } from '../../document';
import type { ExportCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { forgetFonts, originalFont } from './originalFont';
////////////////////////////////////////////////////////////////////////////////////////??

const FONT = new Uint8Array(100).fill(7);
const ctxWith = (get: (name: string) => unknown, source: object = { kind: 'pdf', docId: 'a', pageIndex: 2 }) => {
  const getPage = vi.fn(async (_n: number) => ({ getOperatorList: async () => ({}), commonObjs: { get } }));
  return { ctx: { modelPage: { source }, state: { sources: { a: { pdfjs: { getPage } } } } } as unknown as ExportCtx, getPage };
};
const line = (fontName: string) => ({ fontName }) as Line;

beforeEach(forgetFonts);

describe('the font a run is set in', () => {
  it('is read from its page once, whichever way pdf.js holds it', async () => {
    const { ctx, getPage } = ctxWith(() => ({ data: FONT.buffer }));
    const font = originalFont(ctx, line('f1'));
    expect(font?.key).toBe('a:2:f1');
    expect(await font?.load()).toEqual(FONT);
    expect(await originalFont(ctx, line('f1'))?.load()).toEqual(FONT);
    expect(getPage.mock.calls).toEqual([[3]]);
    forgetFonts();
    await font?.load();
    expect(getPage).toHaveBeenCalledTimes(2);
  });

  it('is nothing when there are no bytes that could be a font', async () => {
    const answers = [null, {}, { data: new Uint8Array(3) }];
    for (const [i, answer] of answers.entries()) expect(await originalFont(ctxWith(() => answer).ctx, line(`f${i}`))?.load()).toBeNull();
    const broken = ctxWith(() => {
      throw new Error('not resolved yet');
    });
    expect(await originalFont(broken.ctx, line('f9'))?.load()).toBeNull();
  });

  it('is not looked for on a page that came from no file, or for a run without a font', () => {
    expect(originalFont(ctxWith(() => null, { kind: 'blank' }).ctx, line('f1'))).toBeUndefined();
    expect(originalFont(ctxWith(() => null).ctx, line(''))).toBeUndefined();
  });
});
