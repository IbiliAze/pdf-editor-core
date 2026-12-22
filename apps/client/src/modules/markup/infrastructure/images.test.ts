////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { importDataUrl, importImage } from './importImage';
import { removeWhiteBackground, renderTypedSignature, strokePath, trimTransparent } from './signatureImage';
////////////////////////////////////////////////////////////////////////////////////////??

const painted = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
  const canvas = canvasOf(width, height);
  paint(canvas.getContext('2d') as unknown as CanvasRenderingContext2D);
  return canvas;
};
const filled = (width: number, height: number, colour: string) =>
  painted(width, height, ctx => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, width, height);
  });
const pictureOf = async (canvas: ReturnType<typeof canvasOf>) => new Blob([(await canvas.encode('png')) as BlobPart], { type: 'image/png' });
const pixel = (canvas: HTMLCanvasElement, x: number, y: number) => [...(canvas.getContext('2d')?.getImageData(x, y, 1, 1).data ?? [])];

beforeEach(installEngine);

describe('a picture that is added', () => {
  it('becomes a JPEG, unless something in it is see-through', async () => {
    expect(await importImage(await pictureOf(filled(64, 32, '#336699')))).toMatchObject({ mime: 'image/jpeg', width: 64, height: 32 });
    expect(await importImage(await pictureOf(filled(64, 32, 'rgba(0, 0, 0, 0.5)')))).toMatchObject({ mime: 'image/png' });
  });

  it('is made smaller when it has more detail than a page can show', async () => {
    expect(await importImage(await pictureOf(filled(4800, 30, '#336699')))).toMatchObject({ width: 2400, height: 15 });
  });

  it('can be a drawing from the page itself', async () => {
    const asset = await importDataUrl(filled(8, 8, 'rgba(255, 0, 0, 0.2)').toDataURL('image/png'));
    expect(asset).toMatchObject({ mime: 'image/png', width: 8, height: 8, url: expect.stringMatching(/^blob:/) });
  });

  it('is refused in words when the browser has no canvas to give or no picture to make of it', async () => {
    const picture = await pictureOf(filled(8, 8, '#336699'));
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    await expect(importImage(picture)).rejects.toThrow('Could not read that image.');
    vi.stubGlobal('document', { createElement: () => Object.assign(canvasOf(8, 8), { toBlob: (give: (blob: null) => void) => give(null) }) });
    await expect(importImage(picture)).rejects.toThrow('Could not read that image.');
  });
});

describe('a signature', () => {
  it('is cut to its ink, with a little room around it', () => {
    const canvas = painted(200, 100, ctx => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(80, 40, 20, 10);
    });
    const cut = trimTransparent(canvas);
    expect([cut.width, cut.height]).toEqual([32, 22]);
    expect(pixel(cut, 7, 7)).toEqual([0, 0, 0, 255]);
    expect(trimTransparent(filled(10, 10, '#000000'))).toMatchObject({ width: 10, height: 10 });
  });

  it('is left as it is when there is no ink, or nothing to look at', () => {
    const empty = canvasOf(20, 20);
    expect(trimTransparent(empty)).toBe(empty);
    const unseen = { width: 9, height: 9, getContext: () => null } as unknown as HTMLCanvasElement;
    expect(trimTransparent(unseen)).toBe(unseen);
    expect(removeWhiteBackground(unseen)).toBe(unseen);
    const nothing = { width: 0, height: 0, getContext: () => ({}) } as unknown as HTMLCanvasElement;
    expect(trimTransparent(nothing)).toBe(nothing);
  });

  it('follows the hand, and a tap leaves a dot', () => {
    const drawn = (points: { x: number; y: number }[]) => painted(60, 60, ctx => strokePath(ctx, points, 6, '#0000ff'));
    const line = drawn([
      { x: 10, y: 30 },
      { x: 30, y: 30 },
      { x: 50, y: 30 },
    ]);
    expect(pixel(line, 40, 30)).toEqual([0, 0, 255, 255]);
    expect(pixel(line, 40, 45)[3]).toBe(0);
    expect(pixel(drawn([{ x: 30, y: 30 }]), 30, 30)).toEqual([0, 0, 255, 255]);
    expect(pixel(drawn([]), 30, 30)[3]).toBe(0);
  });

  it('can be typed, and is set once its font is there', async () => {
    const load = vi.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('offline'));
    Object.assign(document, { fonts: { load } });
    const [short, long] = [await renderTypedSignature('Al', 'serif', '#000000'), await renderTypedSignature('Alexandra', 'serif', '#000000')];
    expect(load).toHaveBeenCalledWith('96px serif');
    expect(long.width).toBeGreaterThan(short.width);
    expect((await renderTypedSignature('', 'serif', '#000000')).width).toBeGreaterThanOrEqual(32);
  });

  it('loses the paper it was photographed on, and keeps the ink', () => {
    const photo = painted(60, 40, ctx => {
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, 60, 40);
      ctx.fillStyle = '#101010';
      ctx.fillRect(20, 10, 20, 20);
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(40, 10, 4, 20);
    });
    const ink = removeWhiteBackground(photo);
    expect([ink.width, ink.height]).toEqual([36, 32]);
    expect(pixel(ink, 0, 0)[3]).toBe(0);
    expect(pixel(ink, 10, 10)).toEqual([16, 16, 16, 255]);
    // The edge between the two fades.
    expect(pixel(ink, 28, 10)[3]).toBeGreaterThan(8);
    expect(pixel(ink, 28, 10)[3]).toBeLessThan(200);
  });
});
