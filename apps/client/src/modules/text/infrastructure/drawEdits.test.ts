////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { elements, freshEditor } from '../../../test/editor';
import { drawnPage, installEngine, openBytes, readBack, written } from '../../../test/engine';
import { element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Line } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { commitSession, editor } from '../../workspace';
import { applyStyle } from '../../workspace/application/style';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { updateSessionText } from '../application/sessions';
import { openLine } from '../application/tools';
////////////////////////////////////////////////////////////////////////////////////////??

const PAGE = [
  {
    lines: [
      ['Quarterly report', 40, 250, 20],
      ['The first line of a paragraph that goes on', 40, 180],
      ['with a second line which is as long as that', 40, 166],
      ['and then it ends here.', 40, 152],
    ] as [string, number, number, number?][],
  },
];
let whole: Uint8Array;
let subset: Uint8Array;

beforeAll(async () => {
  [whole, subset] = await Promise.all([true, false].map(async wholeFont => (await written(PAGE, { wholeFont })).save()));
});

beforeEach(() => {
  installEngine();
  freshEditor();
});

const line = (start: string): Line => openDocument.get().pageText[openDocument.get().pages[0].id].lines.find(({ text }) => text.startsWith(start))!;
const retype = (start: string, next: string, style?: Parameters<typeof applyStyle>[0]): void => {
  openLine(line(start), null, { x: 0, y: 0, w: 400, h: 300 });
  updateSessionText(next);
  if (style) applyStyle(style);
  commitSession();
};
const exported = () => buildPdf(exportStateOf());
/** What the file says besides what it said before. */
const added = async (bytes: Uint8Array) => {
  const before = new Set(PAGE[0].lines.map(([text]) => text));
  return (await readBack(bytes)).filter(({ text }) => !before.has(text));
};

describe('a changed line in the file', () => {
  it('stands where the line stood, at its size, over a cover of the colour of the paper', async () => {
    await openBytes(whole);
    retype('Quarterly', 'Yearly notes');
    openDocument.set({ elements: elements().map(el => ({ ...el, bg: '#fde68a' }) as never) });
    const bytes = await exported();
    const [text] = await added(bytes);
    expect(text).toMatchObject({ text: 'Yearly notes', size: 20 });
    expect(text.x).toBeCloseTo(40, 1);
    expect(text.y).toBeCloseTo(250, 1);
    // To the right of the shorter words, where the old ones went on.
    const { at } = await drawnPage(bytes);
    expect(at(170, 300 - 255)).toBe('#fde68a');
  });

  it('is drawn from the first letter that changed, so the ones before keep their place', async () => {
    await openBytes(whole);
    openDocument.set({
      pageText: Object.fromEntries(
        Object.entries(openDocument.get().pageText).map(([id, text]) => [
          id,
          // As a PDF has it that was set in two pieces.
          {
            ...text,
            lines: text.lines.map(l =>
              l.text.startsWith('Quarterly')
                ? {
                    ...l,
                    spans: [
                      { ...l.spans[0], str: 'Quarterly ', width: 90 },
                      { ...l.spans[0], str: 'report', x: l.x + 90, width: 60 },
                    ],
                  }
                : l,
            ),
          },
        ]),
      ),
    });
    retype('Quarterly', 'Quarterly review');
    const [text] = await added(await exported());
    expect(text.text).toBe('review');
    expect(text.x).toBeCloseTo(40 + 90 - 0.5, 1);
  });

  it('is set in the font of the document when that has the letters', async () => {
    await openBytes(whole);
    const fetched = vi.spyOn(globalThis, 'fetch');
    retype('Quarterly', 'Żółw');
    expect((await added(await exported()))[0].text).toBe('Żółw');
    expect(fetched).not.toHaveBeenCalled();
  });

  it('is set in the family that stands in for it when it lacks one', async () => {
    await openBytes(subset);
    const fetched = vi.spyOn(globalThis, 'fetch');
    retype('Quarterly', 'Żółw');
    expect((await added(await exported()))[0].text).toBe('Żółw');
    expect(fetched).toHaveBeenCalledWith('/app/fonts/arimo-regular.ttf');
  });

  it('takes the font, the size and the colour it was given', async () => {
    await openBytes(whole);
    retype('Quarterly', 'Big', { family: 'Times', bold: true, size: 30, color: '#ff0000' });
    const bytes = await exported();
    expect(await added(bytes)).toMatchObject([{ text: 'Big', size: 30 }]);
    expect(everything(bytes)).toContain('Times-Bold');
    expect(everything(bytes)).toContain('1 0 0 rg');
  });

  it('covers the line and writes nothing when the text was deleted', async () => {
    await openBytes(whole);
    retype('Quarterly', '');
    expect(await added(await exported())).toEqual([]);
  });

  it('is nothing when the line is not known', async () => {
    await openBytes(whole);
    const { id } = openDocument.get().pages[0];
    openDocument.set({
      elements: [
        element({ id: 1, type: 'edit', pageId: id, lineId: 'gone', text: 'lost', bg: '#ffffff', color: '#000000' }),
        element({ id: 2, type: 'blockedit', pageId: id, blockId: 'gone', text: 'lost', bg: '#ffffff', color: '#000000' }),
      ],
    });
    expect(await added(await exported())).toEqual([]);
  });
});

describe('a changed paragraph in the file', () => {
  const LONG =
    'A new text that is a good deal longer than the old one was, so that it takes more lines than there were before and runs on below the end of them.';
  const rewrite = (next: string, style?: Parameters<typeof applyStyle>[0]): void => {
    editor.set({ tool: 'editpara' });
    retype('with a', next, style);
  };
  const align = (how: 'center' | 'right'): void =>
    openDocument.set(({ pageText }) => ({
      pageText: Object.fromEntries(
        Object.entries(pageText).map(([id, text]) => [id, { ...text, blocks: text.blocks.map(block => ({ ...block, align: how })) }]),
      ),
    }));

  it('is broken into lines of the width it had, at the distance it had', async () => {
    await openBytes(whole);
    const { width } = openDocument.get().pageText[openDocument.get().pages[0].id].blocks[0];
    rewrite(LONG);
    const lines = await added(await exported());
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.map(({ text }) => text).join(' ')).toBe(LONG);
    expect(lines.map(({ y }) => Math.round(y))).toEqual(lines.map((_, i) => 180 - 14 * i));
    expect(lines.every(({ x }) => Math.abs(x - 40) < 0.1)).toBe(true);
    expect(width).toBeLessThan(260);
  });

  it('covers what the new lines run over', async () => {
    await openBytes(whole);
    rewrite(LONG);
    openDocument.set({ elements: elements().map(el => ({ ...el, bg: '#fde68a' }) as never) });
    const { at } = await drawnPage(await exported());
    expect(at(41, 300 - 180 + 14 * 3 + 1)).toBe('#fde68a');
  });

  it('keeps to the side or the middle that it had', async () => {
    await openBytes(whole);
    align('right');
    rewrite('Short.');
    const [right] = await added(await exported());
    openDocument.get().undo();
    align('center');
    rewrite('Short.');
    const [middle] = await added(await exported());
    expect(right.x).toBeGreaterThan(middle.x);
    expect(middle.x).toBeGreaterThan(100);
  });

  it('takes the style it was given, and keeps an empty line empty', async () => {
    await openBytes(whole);
    rewrite('One\n\nTwo', { size: 8, color: '#0000ff' });
    const lines = await added(await exported());
    expect(lines).toMatchObject([
      { text: 'One', size: 8 },
      { text: 'Two', size: 8 },
    ]);
    expect(lines[0].y - lines[1].y).toBeCloseTo(28, 0);
  });
});

describe('text that stands at an angle', () => {
  it('is covered and written along its own line', async () => {
    const turned = await (await written([{ size: [400, 300], rotate: 90, lines: [['Quarterly report', 40, 250, 20]] }], { wholeFont: true })).save();
    await openBytes(turned);
    expect(line('Quarterly').angle).toBe(90);
    retype('Quarterly', 'Yearly');
    const [text] = await added(await exported());
    expect(text).toMatchObject({ text: 'Yearly' });
    expect([text.x, text.y].map(Math.round)).toEqual([40, 250]);
  });
});

describe('on a page that counts in larger steps than a point', () => {
  const UNIT = 2;
  const openDoubled = async () => {
    const doc = await PDFDocument.load(whole);
    doc.getPage(0).node.set(PDFName.of('UserUnit'), PDFNumber.of(UNIT));
    await openBytes(await doc.save());
  };

  it('a changed line stands where the line stood, at its size, and covers what it was long', async () => {
    await openDoubled();
    retype('Quarterly', 'Yearly');
    openDocument.set({ elements: elements().map(el => ({ ...el, bg: '#fde68a' }) as never) });
    const bytes = await exported();
    const [text] = await added(bytes);
    expect(text).toMatchObject({ text: 'Yearly' });
    expect(text.size).toBeCloseTo(20, 1);
    expect(text.x).toBeCloseTo(40, 1);
    expect(text.y).toBeCloseTo(250, 1);
    // The page is shown at twice its size. The old words end near 180 of its own units, and the cover with them.
    const { at } = await drawnPage(bytes);
    expect(at(UNIT * 170, UNIT * (300 - 255))).toBe('#fde68a');
    expect(at(UNIT * 190, UNIT * (300 - 255))).toBe('#ffffff');
  });

  it('a paragraph keeps its lines where they were', async () => {
    await openDoubled();
    editor.set({ tool: 'editpara' });
    retype('The first line', 'One new line that is long enough to go on over the end of the first line');
    const texts = await added(await exported());
    expect(texts.map(({ y }) => Math.round(y))).toEqual([180, 166]);
    for (const { x, size } of texts) {
      expect(x).toBeCloseTo(40, 1);
      expect(size).toBeCloseTo(12, 1);
    }
  });
});
