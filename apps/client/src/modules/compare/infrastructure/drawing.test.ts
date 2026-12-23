////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { rgb } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { pdf } from '../../../test/comparedFiles';
import { canvasOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, type PDFDocumentProxy } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawOnScreen } from './drawOnScreen';
import { drawBitmap, drawThumb, scaleFor } from './drawing';
import { inSlices, Stopped } from './inSlices';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page of 400 by 300 with its left half black. */
const half = async (): Promise<PDFDocumentProxy> => {
  const data = await pdf([[]], page => page.drawRectangle({ x: 0, y: 0, width: 200, height: 300, color: rgb(0, 0, 0) }));
  return pdfjsLib.getDocument({ data }).promise;
};
const pointOf = (canvas: HTMLCanvasElement, x: number, y: number): number[] => [
  ...(canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(x, y, 1, 1).data,
];

/** How wide the canvases that are made from here on are said to be at last. The one that node has takes 0 for its usual size. */
const widths = (): number[] => {
  const said: number[] = [];
  const { createElement } = document;
  vi.spyOn(document, 'createElement').mockImplementation(((name: string) => {
    const canvas = createElement.call(document, name);
    const own = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(canvas), 'width') as PropertyDescriptor;
    const n = said.push(300) - 1;
    Object.defineProperty(canvas, 'width', {
      get: () => own.get?.call(canvas),
      set: (value: number) => {
        said[n] = value;
        own.set?.call(canvas, value);
      },
    });
    return canvas;
  }) as never);
  return said;
};

beforeEach(() => installEngine());

describe('a page as it is compared', () => {
  it('is drawn on white, and turned when it lies another way', async () => {
    const page = await (await half()).getPage(1);
    const { width, height, data } = await drawBitmap(page, 0.5);
    expect([width, height]).toEqual([200, 150]);
    expect([...data.slice(0, 4), ...data.slice(199 * 4, 200 * 4)]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
    const turned = await drawBitmap(page, 0.5, 90);
    expect([turned.width, turned.height]).toEqual([150, 200]);
    // What was on the left is now above.
    expect([turned.data[100 * 4], turned.data[(199 * 150 + 100) * 4]]).toEqual([0, 255]);
  });

  it('is drawn larger when it is a scan, and smaller when it is as large as a plan', () => {
    const letter = { width: 595, height: 842 };
    expect(scaleFor([letter, letter], false)).toBe(1.5);
    expect(scaleFor([letter, letter], true)).toBe(2.5);
    expect(scaleFor([letter, { width: 4000, height: 4000 }], true)).toBe(0.5);
  });

  it('is known by a few hundred grey squares', async () => {
    const { width, height, ink } = await drawThumb(await (await half()).getPage(1));
    expect([width, height]).toEqual([40, 30]);
    expect([ink[0], ink[39]]).toEqual([1, 0]);
  });

  it('leaves no canvas behind that holds memory, also when it cannot be drawn', async () => {
    const page = await (await half()).getPage(1);
    const said = widths();
    await drawBitmap(page, 0.5);
    vi.spyOn(page, 'render').mockImplementation(() => ({ promise: Promise.reject(new Error('no picture')) }) as never);
    await expect(drawBitmap(page, 0.5)).rejects.toThrow('no picture');
    expect(said).toEqual([0, 0]);
  });

  it('is not compared in a browser that gives no canvas', async () => {
    const page = await (await half()).getPage(1);
    const { document } = globalThis;
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    await expect(drawBitmap(page, 1)).rejects.toThrow('no canvas');
    vi.stubGlobal('document', document);
  });
});

describe('a page on the screen', () => {
  const shown = () => canvasOf(10, 10) as unknown as HTMLCanvasElement;

  it('is drawn as wide as it is shown, and no larger than a browser can hold', async () => {
    const [doc, canvas] = [await half(), shown()];
    await drawOnScreen(doc, 0, 800, canvas, new AbortController().signal);
    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect([pointOf(canvas, 10, 10)[0], pointOf(canvas, 790, 10)[0]]).toEqual([0, 255]);
    await drawOnScreen(doc, 0, 40_000, canvas, new AbortController().signal);
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(9_000_000);
    expect(canvas.width).toBeGreaterThan(3_000);
  });

  it('keeps what it shows when it was overtaken, before the page came and while it was drawn', async () => {
    const [doc, canvas] = [await half(), shown()];
    const early = new AbortController();
    const waiting = drawOnScreen(doc, 0, 800, canvas, early.signal);
    early.abort();
    await waiting;
    expect(canvas.width).toBe(10);
    const late = new AbortController();
    const page = await doc.getPage(1);
    const { render } = page;
    vi.spyOn(page, 'render').mockImplementation(given => {
      const drawing = render.call(page, given);
      late.abort();
      return drawing;
    });
    vi.spyOn(doc, 'getPage').mockResolvedValue(page);
    const said = widths();
    const letGo = vi.spyOn(page, 'cleanup');
    await drawOnScreen(doc, 0, 800, canvas, late.signal).catch(() => undefined);
    expect(canvas.width).toBe(10);
    // What it was drawn into is given back, and the pictures that were taken out of the file for it.
    expect(said).toEqual([0]);
    expect(letGo).toHaveBeenCalled();
  });

  it('shows nothing in a browser that gives no canvas', async () => {
    const [doc, canvas] = [await half(), shown()];
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    await drawOnScreen(doc, 0, 800, canvas, new AbortController().signal);
    expect(canvas.width).toBe(10);
  });
});

describe('long work', () => {
  function* count(steps: number): Generator<void, number> {
    for (let n = 0; n < steps; n += 1) {
      const until = performance.now() + 5;
      while (performance.now() < until);
      yield;
    }
    return steps;
  }

  it('lets the window have its turn, and is given up when nobody waits for it any more', async () => {
    let turns = 0;
    const beat = setInterval(() => (turns += 1), 0);
    expect(await inSlices(count(12))).toBe(12);
    clearInterval(beat);
    expect(turns).toBeGreaterThan(1);
    const stop = new AbortController();
    const running = inSlices(count(1000), stop.signal);
    stop.abort();
    await expect(running).rejects.toBeInstanceOf(Stopped);
  });
});
