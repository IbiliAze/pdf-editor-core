////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { sampleRectColors } from './sampleColors';
////////////////////////////////////////////////////////////////////////////////////////??

const BOX = { x: 10, y: 10, w: 40, h: 12 };
const DARK = '#111827';

const painted = (paper: string, ink?: string): HTMLCanvasElement => {
  const canvas = canvasOf(120, 80);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 120, 80);
  if (ink) {
    ctx.fillStyle = ink;
    ctx.fillRect(24, 26, 30, 6);
  }
  return canvas;
};

beforeEach(installEngine);

describe('the colours of a piece of text', () => {
  it('are the paper around it and the ink in it', () => {
    expect(sampleRectColors(painted('#fde68a', '#7c2d12'), BOX, 2)).toEqual({ bg: '#fde68a', color: '#7c2d12' });
    expect(sampleRectColors(painted('#1f2937', '#f9fafb'), BOX, 2)).toEqual({ bg: '#1f2937', color: '#f9fafb' });
  });

  it('are dark on the paper when nothing there stands out', () => {
    expect(sampleRectColors(painted('#fde68a'), BOX, 2)).toEqual({ bg: '#fde68a', color: DARK });
  });

  it('are dark on white when the page cannot be looked at', () => {
    const plain = { bg: '#ffffff', color: DARK };
    const unseen = [
      sampleRectColors(null as never, BOX, 2),
      sampleRectColors(painted('#000000'), BOX, 0),
      sampleRectColors(painted('#000000'), { x: 500, y: 500, w: 1, h: 1 }, 2),
      sampleRectColors({ width: 100, height: 100, getContext: () => null } as never, BOX, 1),
      sampleRectColors(
        {
          width: 100,
          height: 100,
          getContext: () => {
            throw new Error('tainted');
          },
        } as never,
        BOX,
        1,
      ),
    ];
    expect(unseen).toEqual(unseen.map(() => plain));
  });
});
