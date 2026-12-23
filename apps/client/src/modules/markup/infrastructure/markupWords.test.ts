//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ImageElement, ShapeElement, StampElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { imageHides, shapeHides, stampWords } from './markupWords';
////////////////////////////////////////////////////////////////////////////////////////??

const shape = (more: Partial<ShapeElement>): ShapeElement => ({
  id: 1,
  pageId: 'p1',
  type: 'shape',
  shape: 'rect',
  x: 100,
  y: 100,
  w: 80,
  h: 40,
  color: '#000000',
  strokeWidth: 1,
  fill: '#ffffff',
  opacity: 1,
  ...more,
});
const covers = (areas: readonly { x: number; y: number; w: number; h: number }[], x: number, y: number): boolean =>
  areas.some(area => x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h);

describe('what a shape hides', () => {
  it('is all that is under it when it is filled, whichever way it was drawn', () => {
    expect(shapeHides(shape({}))).toEqual([{ x: 100, y: 100, w: 80, h: 40 }]);
    expect(shapeHides(shape({ x: 180, y: 140, w: -80, h: -40 }))).toEqual([{ x: 100, y: 100, w: 80, h: 40 }]);
  });

  it('is nothing when one can see through it, or it is a line', () => {
    expect(shapeHides(shape({ fill: null }))).toEqual([]);
    expect(shapeHides(shape({ opacity: 0.5 }))).toEqual([]);
    expect(shapeHides(shape({ shape: 'arrow' }))).toEqual([]);
  });

  it('is all of an ellipse, and not the corners of its box', () => {
    const areas = shapeHides(shape({ shape: 'ellipse' }));
    for (let turn = 0; turn < 360; turn += 5) {
      const at = (turn * Math.PI) / 180;
      expect(covers(areas, 140 + 39.9 * Math.cos(at), 120 + 19.9 * Math.sin(at)), `${turn} degrees`).toBe(true);
    }
    for (const [x, y] of [
      [101, 101],
      [179, 101],
      [101, 139],
      [179, 139],
    ])
      expect(covers(areas, x, y)).toBe(false);
  });
});

it('takes only a picture that can have no hole in it for one that hides', () => {
  const image = (more: Partial<ImageElement> = {}): ImageElement => ({
    id: 1,
    pageId: 'p1',
    type: 'image',
    kind: 'image',
    x: 10,
    y: 20,
    w: 30,
    h: 40,
    assetId: 'a',
    ...more,
  });
  const assets = (mime: string) => ({ a: { id: 'a', mime } }) as never;
  expect(imageHides(image(), assets('image/jpeg'))).toEqual([{ x: 10, y: 20, w: 30, h: 40 }]);
  expect(imageHides(image(), assets('image/png'))).toEqual([]);
  expect(imageHides(image({ opacity: 0.4 }), assets('image/jpeg'))).toEqual([]);
  expect(imageHides(image(), {})).toEqual([]);
});

it('tells the words of a stamp and its date where they are, also when it stands on its side', () => {
  const measureText = (text: string): { width: number } => ({ width: text.length * 50 });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ font: '', measureText }) }) });
  const stamp: StampElement = {
    id: 1,
    pageId: 'p1',
    type: 'stamp',
    x: 200,
    y: 100,
    text: 'PAID',
    date: '3 May',
    size: 20,
    color: '#000000',
    font: { family: 'Arimo', bold: true, italic: false },
  };
  const [words, date] = stampWords(stamp);
  expect([words.text, date.text]).toEqual(['PAID', '3 May']);
  // Its middle is that of the stamp, and the date is under the words.
  expect(words.x + words.width / 2).toBeCloseTo(200);
  expect(date.x + date.width / 2).toBeCloseTo(200);
  expect(date.baseline).toBeGreaterThan(words.baseline);
  expect(Math.abs((words.baseline + date.baseline) / 2 - 100)).toBeLessThan(20);
  // On its side it is seen by a frame that is turned along: across is down the page there.
  const [turned] = stampWords({ ...stamp, turn: 90 });
  expect(turned.angle).toBe(90);
  expect(turned.x + turned.width / 2).toBeCloseTo(100);
  expect(turned.baseline + 200).toBeCloseTo(words.baseline - 100);
});
