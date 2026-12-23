//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { fillTemplate, numberSlot } from './layout';
////////////////////////////////////////////////////////////////////////////////////////??

describe('fillTemplate', () => {
  it('fills the page number and the total', () => {
    expect(fillTemplate('Page {n} of {N}', 0, 3, 'report')).toBe('Page 1 of 3');
    expect(fillTemplate('Page {n} of {N}', 2, 3, 'report')).toBe('Page 3 of 3');
  });

  it('offsets both numbers when numbering starts elsewhere', () => {
    expect(fillTemplate('{n}/{N}', 0, 3, 'report', 5)).toBe('5/7');
  });

  it('fills the file name and leaves unknown braces alone', () => {
    expect(fillTemplate('{filename} — {chapter}', 0, 1, 'report')).toBe('report — {chapter}');
  });

  it('handles an empty template', () => {
    expect(fillTemplate('', 0, 1, 'report')).toBe('');
  });
});

describe('numberSlot', () => {
  const PAGE = { x: 0, y: 0, w: 600, h: 800 };

  it('puts a top position at the margin and a bottom one near the foot', () => {
    expect(numberSlot('tc', PAGE, 30, 10).y).toBe(30);
    expect(numberSlot('bc', PAGE, 30, 10).y).toBeCloseTo(800 - 30 - 12);
  });

  it('derives the alignment from the corner', () => {
    expect(numberSlot('tl', PAGE, 30, 10).align).toBe('left');
    expect(numberSlot('tc', PAGE, 30, 10).align).toBe('center');
    expect(numberSlot('br', PAGE, 30, 10).align).toBe('right');
  });

  it('spans the page between the margins', () => {
    const slot = numberSlot('bc', PAGE, 30, 10);
    expect(slot.x).toBe(30);
    expect(slot.width).toBe(540);
  });

  it('goes by the edges of what is shown of a page that was cropped', () => {
    const shown = { x: 100, y: 200, w: 300, h: 400 };
    expect(numberSlot('tl', shown, 30, 10)).toEqual({ x: 130, y: 230, width: 240, align: 'left' });
    expect(numberSlot('br', shown, 30, 10).y).toBeCloseTo(600 - 30 - 12);
  });
});
