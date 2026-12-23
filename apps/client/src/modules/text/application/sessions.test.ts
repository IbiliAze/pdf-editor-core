////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, dragOver, elements, freshEditor } from '../../../test/editor';
import { canvasOf, installEngine, openBytes, written } from '../../../test/engine';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Line } from '../../document';
import { applyStyle } from '../../workspace/application/style';
import { commitSession, editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { cancelSession, startLineEdit, updateSessionText } from './sessions';
import { openLine, textTool } from './tools';
////////////////////////////////////////////////////////////////////////////////////////??

/** A heading by itself, and a paragraph of three lines. */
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

/** All of the page. */
const SHOWN = { x: 0, y: 0, w: 400, h: 300 };

const text = () => openDocument.get().pageText[openDocument.get().pages[0].id];
const line = (start: string): Line => text().lines.find(candidate => candidate.text.startsWith(start))!;
const session = () => editor.get().session as { text: string; caret?: number; bg: string; color: string; kind: string };
/** Opens a line, types this in place of it and leaves it. */
const retype = (start: string, next: string): void => {
  openLine(line(start), null, SHOWN);
  updateSessionText(next);
  commitSession();
};

let bytes: Uint8Array;
beforeAll(async () => {
  bytes = await (await written(PAGE)).save();
});

beforeEach(async () => {
  installEngine();
  freshEditor();
  await openBytes(bytes);
});

describe('changing a line', () => {
  it('keeps the letters that did not change as they are in the file', () => {
    retype('Quarterly', 'Quarterly review');
    const [edit] = elements();
    expect(edit).toMatchObject({ type: 'edit', lineId: line('Quarterly').id, text: 'Quarterly review' });
    expect(editor.get().selectedIds).toEqual([edit.id]);
  });

  it('is no change when the text is what it was', () => {
    retype('Quarterly', 'Quarterly report');
    expect(elements()).toEqual([]);
    expect(openDocument.get().past).toEqual([]);
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('changes the same edit the second time, and takes it away when the first words are back', () => {
    retype('Quarterly', 'Annual report');
    const [{ id }] = elements();
    openLine(line('Quarterly'), null, SHOWN);
    expect(session().text).toBe('Annual report');
    updateSessionText('Yearly report');
    commitSession();
    expect(elements()).toMatchObject([{ id, text: 'Yearly report' }]);
    retype('Quarterly', 'Quarterly report');
    expect(elements()).toEqual([]);
  });

  it('keeps a new font, size or colour with it, and what is not new is left to the document', () => {
    openLine(line('Quarterly'), null, SHOWN);
    applyStyle({ family: 'Lato', bold: true, size: 30, color: '#ff0000' });
    commitSession();
    expect(elements()).toMatchObject([{ font: { family: 'Lato', bold: true, italic: false }, size: 30, color: '#ff0000', keep: 0 }]);
    openDocument.get().undo();
    retype('Quarterly', 'Other');
    expect(elements()[0]).not.toHaveProperty('font');
    expect(elements()[0]).not.toHaveProperty('size');
  });

  it('can be given up', () => {
    openLine(line('Quarterly'), null, SHOWN);
    updateSessionText('Nonsense');
    cancelSession();
    updateSessionText('More nonsense');
    expect(editor.get().session).toBeNull();
    expect(elements()).toEqual([]);
  });

  it('ends without a trace when its page is gone', () => {
    openLine(line('Quarterly'), null, SHOWN);
    updateSessionText('Nonsense');
    openDocument.set({ pageText: {} });
    commitSession();
    expect(elements()).toEqual([]);
  });
});

describe('opening a line', () => {
  it('takes its colours from where it is in the window of a page that was cropped', () => {
    const { x, top, width, height } = line('Quarterly');
    const shown = { x: x - 10, y: top - 10, w: 200, h: 100 };
    const canvas = canvasOf(400, 200);
    const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 400, 200);
    // Under the line and a little around it. Read as the whole page, the canvas would have white there.
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(10, 10, (width + 10) * 2, (height + 10) * 2);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(30, 30, width, height);
    openLine(line('Quarterly'), canvas, shown);
    expect(session()).toMatchObject({ bg: '#fef3c7', color: '#1e3a8a' });
  });

  it('takes its colours from the page', () => {
    const canvas = canvasOf(800, 600);
    const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, 800, 600);
    ctx.fillStyle = '#1e3a8a';
    const { x, top, width, height } = line('Quarterly');
    ctx.fillRect(x * 2 + 10, top * 2 + 10, width, height);
    openLine(line('Quarterly'), canvas, SHOWN);
    expect(session()).toMatchObject({ bg: '#fef3c7', color: '#1e3a8a' });
  });

  it('puts the caret where the line was pressed', () => {
    const at = (offset: number): number | undefined => {
      startLineEdit(line('Quarterly'), null, SHOWN, line('Quarterly').x + offset);
      return session().caret;
    };
    expect(at(-5)).toBe(0);
    expect(at(line('Quarterly').width / 2)).toBeGreaterThan(5);
    expect(at(line('Quarterly').width / 2)).toBeLessThan(11);
    expect(at(5000)).toBe('Quarterly report'.length);
    startLineEdit(line('Quarterly'), null, SHOWN);
    expect(session().caret).toBeUndefined();
  });

  it('keeps what was typed in the line before', () => {
    openLine(line('Quarterly'), null, SHOWN);
    updateSessionText('Annual report');
    openLine(line('The first'), null, SHOWN);
    expect(elements()).toMatchObject([{ text: 'Annual report' }]);
  });
});

describe('changing a paragraph', () => {
  const open = (): void => {
    editor.set({ tool: 'editpara' });
    openLine(line('with a'), null, SHOWN);
  };

  it('opens all of its lines as one text', () => {
    open();
    expect(session()).toMatchObject({
      kind: 'block',
      text: 'The first line of a paragraph that goes on with a second line which is as long as that and then it ends here.',
    });
  });

  it('opens a line by itself when it belongs to no paragraph', () => {
    editor.set({ tool: 'editpara' });
    openLine(line('Quarterly'), null, SHOWN);
    expect(session().kind).toBe('line');
  });

  it('takes the place of changes to its lines, in one edit', () => {
    retype('with a', 'with another line');
    open();
    updateSessionText('Something else altogether.');
    applyStyle({ size: 9, italic: true });
    commitSession();
    expect(elements()).toMatchObject([{ type: 'blockedit', text: 'Something else altogether.', size: 9, font: { italic: true } }]);
    open();
    expect(session().text).toBe('Something else altogether.');
    cancelSession();
  });

  it('is no change when nothing is different, and keeps a new distance between the lines', () => {
    open();
    commitSession();
    expect(elements()).toEqual([]);
    open();
    updateSessionText('Shorter.');
    editor.set(s => ({ session: { ...s.session, lineHeight: 30 } as never }));
    commitSession();
    expect(elements()).toMatchObject([{ pitch: 30 }]);
    open();
    updateSessionText('The first line of a paragraph that goes on with a second line which is as long as that and then it ends here.');
    editor.set(s => ({ session: { ...s.session, lineHeight: text().blocks[0].pitch } as never }));
    commitSession();
    expect(elements()).toEqual([]);
  });

  it('takes its colours from the page', () => {
    const canvas = canvasOf(400, 300);
    const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#dcfce7';
    ctx.fillRect(0, 0, 400, 300);
    editor.set({ tool: 'editpara' });
    openLine(line('with a'), canvas, SHOWN);
    expect(session()).toMatchObject({ bg: '#dcfce7', color: '#111827' });
  });

  it('ends without a trace when its page is gone', () => {
    open();
    updateSessionText('Nonsense');
    openDocument.set({ pageText: {} });
    commitSession();
    expect(elements()).toEqual([]);
  });
});

describe('a press on something added, with a text tool in hand', () => {
  const press = (el: ReturnType<typeof element>) => {
    const event = at({ x: 0, y: 0 });
    const [page] = openDocument.get().pages;
    return { taken: textTool.elementPointerDown?.(el, { page, canvas: null, event: event as never }), event };
  };

  it('opens a change to the text again, and keeps the focus from moving away', () => {
    retype('Quarterly', 'Annual report');
    const { taken, event } = press(elements()[0]);
    expect(taken).toBe(true);
    expect(session().text).toBe('Annual report');
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('opens a changed paragraph again', () => {
    editor.set({ tool: 'editpara' });
    openLine(line('with a'), null, SHOWN);
    updateSessionText('Shorter.');
    commitSession();
    press(elements()[0]);
    expect(session()).toMatchObject({ kind: 'block', text: 'Shorter.' });
  });

  it('goes no further on anything else, or when the line is gone', () => {
    for (const el of [
      element({ type: 'whiteout', pageId: 'p' }),
      element({ type: 'edit', pageId: 'p', lineId: 'gone' }),
      element({ type: 'blockedit', pageId: 'p', blockId: 'gone' }),
    ]) {
      const { taken, event } = press(el);
      expect(taken).toBe(true);
      expect(event.preventDefault).not.toHaveBeenCalled();
    }
    expect(editor.get().session).toBeNull();
  });

  it('does nothing on empty page', () => {
    editor.set({ tool: 'edittext' });
    dragOver(openDocument.get().pages[0], [{ x: 1, y: 1 }]);
    expect(elements()).toEqual([]);
  });
});

describe('the text of a document', () => {
  it('is not read again when its page is turned, and lies where the page now shows it', async () => {
    const [page] = openDocument.get().pages;
    const { pdfjs } = Object.values(openDocument.get().sources)[0];
    const reading = vi.spyOn(await pdfjs.getPage(1), 'getTextContent');
    openDocument.get().commit(s => ({ ...s, pages: [{ ...page, rotation: 90, width: page.height, height: page.width }] }));
    await openDocument.get().ensurePageText(page.id);
    expect(reading).not.toHaveBeenCalled();
    expect(line('Quarterly').angle).toBe(90);
  });
});
