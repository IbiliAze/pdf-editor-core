////////////////////////////////////////////////////////////////////////////////////??TEST
import { installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////////////??

const ARIMO = { family: 'Arimo', bold: false, italic: false } as const;

/** It keeps its canvas, so each test starts with a new one. */
const fresh = async () => {
  vi.resetModules();
  return (await import('./measureText')).measureText;
};

describe('measuring text', () => {
  it('is done by a canvas', async () => {
    installEngine();
    const measureText = await fresh();
    const one = measureText('word', 20, ARIMO);
    expect(one).toBeGreaterThan(10);
    expect(measureText('word', 40, ARIMO)).toBeCloseTo(one * 2, 0);
  });

  it('is a guess where there is none', async () => {
    const measureText = await fresh();
    expect(measureText('word', 20, ARIMO)).toBe(40);
  });

  it('is nothing where one is there and cannot be drawn on', async () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const measureText = await fresh();
    expect(measureText('word', 20, ARIMO)).toBe(0);
  });
});
