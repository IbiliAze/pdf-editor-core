////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, blankPages, dragOver, editorWith, elements } from '../../../test/editor';
import { installEngine } from '../../../test/engine';
import { element, PIXEL } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, rotatePointForPage, type EditorElement } from '../../document';
import { boundsOf, commitSession, editor, kindOf } from '../../workspace';
import { applyStyle } from '../../workspace/application/style';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../../workspace/application/pointer';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { placeSignature, useSigning } from './images';
import { typeInTextBox } from './textBoxes';
import { useLinkDialog } from './tools';
////////////////////////////////////////////////////////////////////////////////////////??

const [first, second] = blankPages(2);
const CORNERS = [
  { x: 60, y: 50 },
  { x: 100, y: 80 },
];
const use = (tool: string, points = CORNERS, more?: Parameters<typeof at>[1]): EditorElement[] => {
  editor.set({ tool });
  dragOver(first, points, more);
  return elements();
};

beforeEach(() => editorWith([], [first, second]));

describe('the tools that draw a box', () => {
  it.each(['whiteout', 'highlight', 'link'])('add one from corner to corner, whichever came first: %s', tool => {
    expect(use(tool, [...CORNERS].reverse())).toMatchObject([{ type: tool, pageId: 'p1', x: 60, y: 50, w: 40, h: 30 }]);
  });

  it.each(['whiteout', 'highlight', 'link', 'rect', 'line'])('add nothing for a click: %s', tool => {
    expect(use(tool, [CORNERS[0], { x: 61, y: 51 }])).toEqual([]);
    expect(editor.get().liveDraw).toBeNull();
  });

  it('do not go on over another page', () => {
    editor.set({ tool: 'whiteout' });
    pagePointerDown(at(CORNERS[0]) as never, first, null);
    pagePointerMove(at(CORNERS[1]) as never, second, null);
    expect(editor.get().liveDraw).toMatchObject({ w: 0, h: 0 });
  });

  it('keep the way a line was drawn, and turn a rectangle the right way round', () => {
    const back = [...CORNERS].reverse();
    expect(use('arrow', back)).toMatchObject([{ shape: 'arrow', x: 100, y: 80, w: -40, h: -30 }]);
    expect(use('rect', back)[1]).toMatchObject({ shape: 'rect', x: 60, y: 50, w: 40, h: 30 });
    expect(use('ellipse', CORNERS, { shiftKey: true })[2]).toMatchObject({ w: 40, h: 40 });
  });

  it('ask where a link should lead as soon as it is there', () => {
    const [link] = use('link');
    expect(useLinkDialog.getState().link).toBe(link);
    expect(editor.get().selectedIds).toEqual([link.id]);
  });
});

describe('the pen', () => {
  it('follows the pointer and leaves out what is no movement', () => {
    expect(use('pen', [...CORNERS, { x: 100.1, y: 80.1 }, { x: 120, y: 90 }])).toMatchObject([{ type: 'path', points: [...CORNERS, { x: 120, y: 90 }] }]);
  });

  it('draws nothing for a click, or over another page', () => {
    expect(use('pen', [CORNERS[0]])).toEqual([]);
    pagePointerDown(at(CORNERS[0]) as never, first, null);
    pagePointerMove(at(CORNERS[1]) as never, second, null);
    pagePointerUp(at(CORNERS[1]) as never, first, null);
    expect(elements()).toEqual([]);
  });
});

describe('a text box', () => {
  it('opens where the page was pressed, in the style of the moment', () => {
    applyStyle({ size: 22, bold: true });
    const [box] = use('text', [CORNERS[0]]);
    expect(box).toMatchObject({ type: 'text', x: 60, y: 50, w: 240, size: 22, font: { family: 'Arimo', bold: true, italic: false } });
    expect(editor.get().session).toEqual({ kind: 'element', id: box.id });
  });

  it('keeps what is typed, and goes when nothing was', () => {
    const [box] = use('text', [CORNERS[0]]);
    typeInTextBox(box.id, 'Hello');
    commitSession();
    expect(elements()).toMatchObject([{ text: 'Hello' }]);
    typeInTextBox(box.id, '  ');
    kindOf(box)?.open?.(box);
    commitSession();
    expect(elements()).toEqual([]);
  });

  it('is all that can be typed in', () => {
    const [box] = use('whiteout');
    typeInTextBox(box.id, 'Hello');
    expect(elements()[0]).not.toHaveProperty('text');
  });
});

describe('a note', () => {
  it('is put down with a press', () => {
    expect(use('note', [CORNERS[0]])).toMatchObject([{ type: 'note', x: 60, y: 50, text: '' }]);
  });
});

describe('pictures', () => {
  const picture = () => new File([PIXEL as BlobPart], 'dot.png', { type: 'image/png' });
  /** The file dialog, which chooses this at once. */
  const choosing = (...files: File[]): void => {
    vi.stubGlobal('document', {
      createElement: (tag: string) => {
        if (tag !== 'input') return canvas();
        const input = { files, onchange: () => undefined, click: () => input.onchange() };
        return input;
      },
    });
  };
  let canvas: () => HTMLElement;

  beforeEach(() => {
    installEngine();
    canvas = document.createElement.bind(document, 'canvas');
  });

  it('are put where the page was pressed, no larger than they are', async () => {
    choosing(picture());
    use('image', [CORNERS[0]]);
    await vi.waitFor(() => expect(elements()).toMatchObject([{ type: 'image', kind: 'image', x: 60, y: 50, w: 1, h: 1 }]));
    expect(Object.keys(openDocument.get().assets)).toHaveLength(1);
  });

  it('are not added when no file was chosen, and the visitor is told when one cannot be read', async () => {
    choosing();
    use('image', [CORNERS[0]]);
    choosing(new File(['words'], 'notes.png'));
    use('image', [CORNERS[0]]);
    await vi.waitFor(() => expect(editor.get().notice).toMatchObject({ type: 'error', msg: expect.stringContaining('Could not add that image') }));
    expect(elements()).toEqual([]);
  });

  it('can be a signature, once it has been made', async () => {
    use('signature', [CORNERS[0]]);
    expect(useSigning.getState().spot).toEqual({ page: first, at: CORNERS[0] });
    const drawn = `data:image/png;base64,${Buffer.from(PIXEL).toString('base64')}`;
    await placeSignature(drawn);
    await placeSignature(drawn);
    expect(elements()).toMatchObject([{ kind: 'signature', x: 60, y: 50 }]);
  });
});

describe('what was added', () => {
  const all = (): Record<string, EditorElement> => {
    const base = { pageId: 'p1', x: 10, y: 20, w: 30, h: 40 };
    return Object.fromEntries(
      [
        { ...base, id: 1, type: 'text', text: 'Hello', size: 10, color: '#000000', font: { family: 'Arimo', bold: false, italic: false }, h: undefined },
        { ...base, id: 2, type: 'image', assetId: 'a', kind: 'image' },
        { ...base, id: 3, type: 'note', text: '', color: '#fde047', w: undefined, h: undefined },
        {
          id: 4,
          type: 'path',
          pageId: 'p1',
          color: '#000000',
          width: 2,
          points: [
            { x: 10, y: 20 },
            { x: 40, y: 60 },
          ],
        },
        { ...base, id: 5, type: 'shape', shape: 'line', w: -30, color: '#000000', strokeWidth: 1, fill: null, opacity: 1 },
        { ...base, id: 6, type: 'shape', shape: 'rect', color: '#000000', strokeWidth: 1, fill: null, opacity: 1 },
      ].map(value => [`${value.type}${value.id}`, element(value)]),
    );
  };
  const kind = (el: EditorElement) => kindOf(el)!;

  it('is found where it is', () => {
    expect(Object.values(all()).map(boundsOf)).toEqual([
      { x: 10, y: 20, w: 30, h: 12.5 },
      { x: 10, y: 20, w: 30, h: 40 },
      { x: 10, y: 20, w: 20, h: 20 },
      { x: 10, y: 20, w: 30, h: 40 },
      { x: -20, y: 20, w: 30, h: 40 },
      { x: 10, y: 20, w: 30, h: 40 },
    ]);
    expect(boundsOf(element({ type: 'path', pageId: 'p1', points: [] }))).toBeNull();
  });

  it('is as high as the lines it is broken into', () => {
    installEngine();
    const { text1 } = all();
    expect(boundsOf({ ...text1, text: 'Hello there, and hello again' } as never)?.h).toBeGreaterThan(25);
  });

  it('moves', () => {
    for (const el of Object.values(all())) {
      const from = boundsOf(el)!;
      expect(boundsOf(kind(el).move!(el, 5, -5)), el.type).toEqual({ ...from, x: from.x + 5, y: from.y - 5 });
    }
  });

  it('turns with its page, and is back after four turns', () => {
    for (const el of Object.values(all())) {
      let turned = el;
      let [w, h] = [400, 300];
      for (let i = 0; i < 4; i += 1) {
        const [pw, ph] = [w, h];
        turned = kind(el).rotatePage!(turned, p => rotatePointForPage(p, 90, pw, ph), 90);
        [w, h] = [h, w];
        if (i === 0) expect(turned, el.type).not.toEqual(el);
      }
      // A picture remembers how far it was turned, and that is not at all.
      expect(turned, el.type).toEqual(el.type === 'image' ? { ...el, turn: 0 } : el);
    }
  });

  it('takes a new size, by its width alone when it is text, and a line keeps its direction', () => {
    const { text1, shape5, shape6 } = all();
    const box = { x: 0, y: 0, w: 5, h: 80 };
    expect(kind(text1).resize!(text1, box)).toMatchObject({ x: 0, y: 0, w: 24 });
    expect(kind(shape5).resize!(shape5, box)).toMatchObject({ w: -5, h: 80 });
    expect(kind(shape6).resize!(shape6, box)).toMatchObject({ w: 5, h: 80 });
    const level = { ...shape5, w: 0, h: 0 } as never;
    expect(kind(shape5).resize!(level, box)).toMatchObject({ w: 5, h: 80 });
  });

  it('opens on a double click when there is something to open', () => {
    const { text1 } = all();
    kind(text1).open!(text1);
    expect(editor.get().session).toEqual({ kind: 'element', id: 1 });
    const link = element({ id: 9, type: 'link', pageId: 'p1', x: 0, y: 0, w: 9, h: 9, target: { kind: 'url', url: '' } });
    kind(link).open!(link);
    expect(useLinkDialog.getState().link).toBe(link);
  });
});
