////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf } from '../../../test/engine';
import { LETTER, wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FontSpec, Line, PageText } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, EditElement } from '../domain/edits';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { blockEditHides, blockEditWords, editHides, editWords } from './editWords';
////////////////////////////////////////////////////////////////////////////////////////??

const BOLD: FontSpec = { family: 'Arimo', bold: true, italic: false };
const text: PageText = wordsOn('p1', LETTER);
const lookup = {
  linesById: Object.fromEntries(text.lines.map(line => [line.id, line])),
  blocksById: Object.fromEntries(text.blocks.map(block => [block.id, block])),
};
const [heading, first, second, third] = text.lines as [Line, Line, Line, Line];
const paragraph = text.blocks.find(({ lineIds }) => lineIds.length === 3)!;

const edit = (more: Partial<EditElement>): EditElement => ({
  id: 1,
  pageId: 'p1',
  type: 'edit',
  lineId: heading.id,
  text: 'New',
  bg: '#ffffff',
  color: '#000000',
  ...more,
});
const blockEdit = (more: Partial<BlockEditElement>): BlockEditElement => ({
  id: 1,
  pageId: 'p1',
  type: 'blockedit',
  blockId: paragraph.id,
  text: 'New',
  bg: '#ffffff',
  color: '#000000',
  ...more,
});

// Letters are measured on a canvas, which node has not.
beforeAll(() => void vi.stubGlobal('document', { createElement: () => canvasOf(300, 150) }));

describe('a changed line', () => {
  it('says what it says now, in its own type or in that it was given', () => {
    expect(editWords(edit({}), lookup)).toMatchObject([{ text: 'New', x: heading.x, baseline: heading.baseline, size: heading.fontHeight, bold: false }]);
    expect(editWords(edit({ font: BOLD, size: 30 }), lookup)).toMatchObject([{ size: 30, bold: true }]);
  });

  it('says nothing when it was emptied, or its line is no longer there', () => {
    expect(editWords(edit({ text: '  ' }), lookup)).toEqual([]);
    expect(editWords(edit({ lineId: 'gone' }), lookup)).toEqual([]);
    expect(editHides(edit({ lineId: 'gone' }), lookup)).toEqual([]);
  });

  it('hides all that it said before, however short it is now, and all that it reaches over', () => {
    expect(editHides(edit({ text: '' }), lookup)).toMatchObject([{ x: heading.x, w: heading.width, y: heading.top, h: heading.height }]);
    const long = 'A great deal more than was there before it was changed';
    const [{ w }] = editHides(edit({ text: long }), lookup);
    expect(w).toBeGreaterThan(heading.width);
    // What was left as it was is a part of what it reaches over.
    const [kept] = editHides(edit({ text: long, keep: 7, coverOffset: 60 }), lookup);
    expect(kept.w).toBeGreaterThan(60);
  });
});

describe('a changed paragraph', () => {
  const LONG =
    'A great deal more than was there before, so much that it takes a row and another row and yet another, and then one more after all of those which makes it four or five rows at the least.';

  it('says its rows one under the other, by its own pitch or by that it was given', () => {
    const rows = blockEditWords(blockEdit({ text: 'One\n\nTwo' }), lookup);
    expect(rows.map(({ text: said, baseline }) => [said, Math.round(baseline - first.baseline)])).toEqual([
      ['One', 0],
      ['Two', Math.round(2 * paragraph.pitch)],
    ]);
    const [, two] = blockEditWords(blockEdit({ text: 'One\nTwo', pitch: 30, size: 20, font: BOLD }), lookup);
    expect(two).toMatchObject({ size: 20, bold: true, baseline: first.baseline + 30 });
  });

  it.each(['center', 'right'] as const)('says them where they stand when they are set to the %s', align => {
    const blocksById = { [paragraph.id]: { ...paragraph, align } };
    const [{ x, width }] = blockEditWords(blockEdit({}), { ...lookup, blocksById });
    const [left, right] = [x - paragraph.x, paragraph.x + paragraph.width - x - width];
    if (align === 'center') expect(left).toBeCloseTo(right);
    else expect(right).toBeCloseTo(0);
    expect(left).toBeGreaterThan(10);
  });

  it('hides each of the lines that it stands in place of, and what its further rows need', () => {
    expect(blockEditHides(blockEdit({}), lookup).map(({ y, w }) => [y, w])).toEqual([first, second, third].map(({ top, width }) => [top, width]));
    const more = blockEditHides(blockEdit({ text: LONG }), lookup);
    expect(more.length).toBeGreaterThan(3);
    expect(more[3]).toMatchObject({ x: paragraph.x, w: paragraph.width });
    expect(more[3].y).toBeGreaterThan(third.top);
  });

  it('says and hides nothing when its paragraph is no longer there', () => {
    expect(blockEditWords(blockEdit({ blockId: 'gone' }), lookup)).toEqual([]);
    expect(blockEditHides(blockEdit({ blockId: 'gone' }), lookup)).toEqual([]);
  });
});
