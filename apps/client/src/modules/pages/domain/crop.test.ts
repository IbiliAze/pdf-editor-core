////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page, Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { croppedBy, cropPages, frameBetween, largeEnough, marginsOf, reframed, sizeInWords, SMALLEST_CROP } from './crop';
////////////////////////////////////////////////////////////////////////////////////////??

const page = (over: Partial<Page> = {}): Page => ({
  id: 'p1',
  source: { kind: 'blank' },
  intrinsicRotation: 0,
  rotation: 0,
  width: 400,
  height: 300,
  ...over,
});
const FRAME: Rect = { x: 100, y: 50, w: 200, h: 150 };

describe('a frame that is drawn', () => {
  it('is the same whichever corner it was begun at', () => {
    const [a, b] = [
      { x: 100, y: 50 },
      { x: 300, y: 200 },
    ];
    expect(frameBetween(a, b, page())).toEqual(FRAME);
    expect(frameBetween(b, a, page())).toEqual(FRAME);
  });

  it('ends where the page does', () => {
    expect(frameBetween({ x: 300, y: 200 }, { x: 900, y: -40 }, page())).toEqual({ x: 300, y: 0, w: 100, h: 200 });
    expect(frameBetween({ x: -5, y: -5 }, { x: 40, y: 700 }, page())).toEqual({ x: 0, y: 0, w: 40, h: 300 });
  });
});

describe('a small frame', () => {
  it('is made as large as something that can be taken hold of, where it is or as near as the page has room', () => {
    expect(largeEnough({ x: 20, y: 30, w: 4, h: 60 }, page())).toEqual({ x: 20, y: 30, w: SMALLEST_CROP, h: 60 });
    expect(largeEnough({ x: 398, y: 299, w: 2, h: 1 }, page())).toEqual({ x: 390, y: 290, w: SMALLEST_CROP, h: SMALLEST_CROP });
    expect(largeEnough(FRAME, page())).toEqual(FRAME);
  });

  it('is told in millimetres, as paper is', () => {
    expect(sizeInWords({ w: 595.28, h: 841.89 })).toBe('210 × 297 mm');
  });
});

describe('a frame that is changed', () => {
  const by = (grip: Parameters<typeof reframed>[1], x: number, y: number) => reframed(FRAME, grip, { x, y }, page());

  it('moves the sides that were taken hold of, and no other', () => {
    expect(by('se', 20, 10)).toEqual({ x: 100, y: 50, w: 220, h: 160 });
    expect(by('nw', 20, 10)).toEqual({ x: 120, y: 60, w: 180, h: 140 });
    expect(by('n', 20, 10)).toEqual({ x: 100, y: 60, w: 200, h: 140 });
    expect(by('w', 20, 10)).toEqual({ x: 120, y: 50, w: 180, h: 150 });
  });

  it('moves as a whole, and stays on the page', () => {
    expect(by('move', 30, -20)).toEqual({ x: 130, y: 30, w: 200, h: 150 });
    expect(by('move', 900, 900)).toEqual({ x: 200, y: 150, w: 200, h: 150 });
    expect(by('move', -900, -900)).toEqual({ x: 0, y: 0, w: 200, h: 150 });
  });

  it('gets no larger than the page and no smaller than can be taken hold of', () => {
    expect(by('se', 900, 900)).toEqual({ x: 100, y: 50, w: 300, h: 250 });
    expect(by('nw', -900, -900)).toEqual({ x: 0, y: 0, w: 300, h: 200 });
    expect(by('se', -900, -900)).toEqual({ x: 100, y: 50, w: SMALLEST_CROP, h: SMALLEST_CROP });
    expect(by('nw', 900, 900)).toEqual({ x: 300 - SMALLEST_CROP, y: 200 - SMALLEST_CROP, w: SMALLEST_CROP, h: SMALLEST_CROP });
  });
});

describe('what is cut off each side', () => {
  it('says the same as the frame', () => {
    expect(marginsOf(page(), FRAME)).toEqual({ top: 50, right: 100, bottom: 100, left: 100 });
    expect(croppedBy(page(), marginsOf(page(), FRAME))).toEqual({ ...page(), crop: FRAME });
  });

  it('is nothing where nothing is cut off, so the page is whole again', () => {
    expect(croppedBy(page({ crop: FRAME }), { top: 0, right: 0, bottom: 0.2, left: 0 })).toEqual(page());
    expect(croppedBy(page({ crop: FRAME }), { top: 0, right: 0, bottom: 0, left: 0 })).not.toHaveProperty('crop');
  });

  it('is refused where nothing would be left', () => {
    expect(croppedBy(page(), { top: 150, right: 0, bottom: 145, left: 0 })).toBeNull();
    expect(croppedBy(page(), { top: 0, right: 250, bottom: 0, left: 250 })).toBeNull();
  });
});

describe('several pages', () => {
  it('lose the same from each side, whatever their size, and one that is too small stays as it was', () => {
    const pages = [page(), page({ id: 'p2', width: 600, height: 500 }), page({ id: 'p3', width: 150 }), page({ id: 'p4' })];
    const { pages: next, tooSmall } = cropPages(pages, ['p1', 'p2', 'p3'], { top: 50, right: 100, bottom: 100, left: 100 });
    expect(next.map(({ crop }) => crop)).toEqual([FRAME, { x: 100, y: 50, w: 400, h: 350 }, undefined, undefined]);
    expect(tooSmall).toEqual(['p3']);
    expect(next[3]).toBe(pages[3]);
  });
});
