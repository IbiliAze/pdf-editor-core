////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type EditorElement } from '../../document';
import { editor } from '../../workspace';
import ElementLayer from '../../workspace/presentation/ElementLayer';
import { useElementEvents } from '../../workspace/presentation/useElementEvents';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useLinkDialog } from '../application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { HIGHLIGHT_COLOR } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

/** The first page's elements, drawn and pressed as they are in the editor. */
const OnPage = () => {
  const page = useDocument(s => s.pages[0]);
  const all = useDocument(s => s.elements);
  const events = useElementEvents(page, useRef<HTMLCanvasElement>(null));
  return <ElementLayer page={page} elements={all} events={events} />;
};

/** One element on a page at twice its size, and what is drawn of it. */
const draw = (el: object) => {
  cleanup();
  editorWith([element({ id: 1, pageId: 'p1', ...el })], blankPages(2));
  editor.set({ zoom: 2, tool: 'select' });
  const { container } = render(<OnPage />);
  return { container, drawn: () => container.firstElementChild as HTMLElement };
};
const selected = () => editor.get().selectedIds;
const mine = <T extends EditorElement>() => elements()[0] as T;
/** Undo, as the shortcut does it. */
const undo = () => act(() => void openDocument.get().undo());

describe('a cover and a highlight', () => {
  const box = { x: 10, y: 20, w: 30, h: 40 };

  it('lie where they were drawn, at the size the page is shown in', () => {
    for (const type of ['whiteout', 'highlight']) {
      const { drawn } = draw({ type, ...box });
      expect(drawn().style).toMatchObject({ left: '20px', top: '40px', width: '60px', height: '80px' });
    }
  });

  it('are the colour of paper and of a marker until they are given one', () => {
    expect(draw({ type: 'whiteout', ...box }).drawn()).toHaveStyle({ background: '#ffffff' });
    expect(draw({ type: 'whiteout', ...box, color: '#123456' }).drawn()).toHaveStyle({ background: '#123456' });
    expect(draw({ type: 'highlight', ...box, color: '' }).drawn()).toHaveStyle({ background: HIGHLIGHT_COLOR });
    expect(draw({ type: 'highlight', ...box, color: '#86efac' }).drawn()).toHaveStyle({ background: '#86efac' });
  });

  it('are selected by a press, and show it', () => {
    for (const type of ['whiteout', 'highlight', 'shape']) {
      const { drawn } = draw({ type, ...box, shape: 'rect', strokeWidth: 2 });
      expect(drawn()).not.toHaveAttribute('data-selected');
      fireEvent.pointerDown(drawn());
      expect(selected()).toEqual([1]);
      expect(drawn()).toHaveAttribute('data-selected');
    }
  });
});

describe('a line drawn by hand', () => {
  const pen = { type: 'path', points: [{ x: 1, y: 2 }, { x: 3, y: 4 }], color: '#dc2626', width: 0.2 }; // prettier-ignore
  const line = (container: HTMLElement) => container.querySelector('polyline')!;

  it('goes through its points, never thinner than can be seen, and a marker lets the text through', () => {
    const { container } = draw(pen);
    expect(line(container)).toHaveAttribute('points', '2,4 6,8');
    expect(line(container)).toHaveAttribute('stroke-width', '1');
    expect(line(container)).toHaveAttribute('opacity', '1');
    expect(line(draw({ ...pen, width: 10, marker: true }).container)).toHaveAttribute('opacity', '0.45');
  });

  it('is pressed on its line and nowhere beside it, and only to select it', () => {
    const { container } = draw(pen);
    act(() => editor.set({ tool: 'pen' }));
    expect(line(container)).toHaveStyle({ pointerEvents: 'none' });
    act(() => editor.set({ tool: 'select' }));
    expect(line(container)).toHaveStyle({ pointerEvents: 'stroke' });
    fireEvent.pointerDown(line(container));
    expect(selected()).toEqual([1]);
    expect(line(container)).toHaveAttribute('data-selected', 'line');
  });
});

describe('a shape', () => {
  const look = { type: 'shape', color: '#dc2626', strokeWidth: 2, fill: null, opacity: 0.5 };
  const attributes = (node: Element | null, ...names: string[]) => names.map(name => Number(node?.getAttribute(name)));

  it('is drawn with room around it for its own line', () => {
    const { container, drawn } = draw({ ...look, shape: 'rect', x: 10, y: 20, w: 30, h: 40, fill: '#fde047' });
    // Six points of room on every side, and all of it twice as large.
    expect(drawn().style).toMatchObject({ left: '8px', top: '28px', width: '84px', height: '104px' });
    const rect = container.querySelector('rect');
    expect(attributes(rect, 'x', 'y', 'width', 'height', 'stroke-width', 'opacity')).toEqual([12, 12, 60, 80, 4, 0.5]);
    expect(rect).toHaveAttribute('fill', '#fde047');
  });

  it('is empty inside until it is given a colour, and an ellipse fills its box', () => {
    const { container } = draw({ ...look, shape: 'ellipse', x: 10, y: 20, w: 30, h: 40, strokeWidth: 0.1 });
    const ellipse = container.querySelector('ellipse');
    // The least room there is, and the thinnest line.
    expect(attributes(ellipse, 'cx', 'cy', 'rx', 'ry', 'stroke-width')).toEqual([34, 44, 30, 40, 0.5]);
    expect(ellipse).toHaveAttribute('fill', 'none');
  });

  it('keeps the way a line was drawn, up and to the left too', () => {
    const { container, drawn } = draw({ ...look, shape: 'line', x: 100, y: 100, w: -50, h: -20 });
    expect(drawn().style).toMatchObject({ left: '88px', top: '148px' });
    expect(attributes(container.querySelector('line'), 'x1', 'y1', 'x2', 'y2')).toEqual([112, 52, 12, 12]);
    expect(container.querySelectorAll('line')).toHaveLength(1);
  });

  it('puts the head of an arrow at the end it was drawn to', () => {
    const { container } = draw({ ...look, shape: 'arrow', x: 10, y: 10, w: 100, h: 0 });
    const [shaft, ...wings] = container.querySelectorAll('line');
    const [tipX, tipY] = attributes(shaft, 'x2', 'y2');
    expect(wings).toHaveLength(2);
    const ends = wings.map(wing => {
      expect(attributes(wing, 'x1', 'y1')).toEqual([tipX, tipY]);
      return attributes(wing, 'x2', 'y2');
    });
    for (const [x] of ends) expect(x).toBeLessThan(tipX);
    expect(ends[0][1] - tipY).toBeCloseTo(tipY - ends[1][1]);
    expect(ends[0][1]).toBeGreaterThan(tipY);
  });

  it('gives no head to an arrow that is too short to point anywhere', () => {
    expect(draw({ ...look, shape: 'arrow', x: 10, y: 10, w: 0.2, h: 0 }).container.querySelectorAll('line')).toHaveLength(1);
  });
});

describe('a text box', () => {
  const box = { type: 'text', x: 10, y: 20, w: 100, text: 'Hello', size: 12, color: '#111827', font: { family: 'Arimo', bold: true, italic: false } };
  const typing = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: 'Text' });
  const boxOnPage = (container: HTMLElement) => container.querySelector('[data-text-box=true]')!;

  it('is set in its own type, at the size the page is shown in', () => {
    const { drawn } = draw({ ...box, align: 'right' });
    expect(drawn().style).toMatchObject({ left: '20px', top: '40px', width: '200px', fontSize: '24px', textAlign: 'right', fontWeight: '700' });
    expect(draw(box).drawn().style.textAlign).toBe('left');
  });

  it('is pressed to select it, and pressed twice to type in it', async () => {
    const { container } = draw(box);
    fireEvent.pointerDown(boxOnPage(container));
    expect(selected()).toEqual([1]);
    expect(typing()).toBeNull();
    fireEvent.doubleClick(boxOnPage(container));
    expect(typing()).toHaveFocus();
    await userEvent.type(typing()!, ' there{Enter}and here');
    expect(mine()).toMatchObject({ text: 'Hello there\nand here' });
    expect(typing()).toHaveAttribute('rows', '2');
    await userEvent.keyboard('{Escape}');
    expect(typing()).toBeNull();
    expect(boxOnPage(container)).toHaveTextContent('Hello there and here');
  });

  it('is no longer dragged about while somebody types in it', () => {
    const { container } = draw(box);
    fireEvent.doubleClick(boxOnPage(container));
    act(() => editor.set({ selectedIds: [] }));
    fireEvent.pointerDown(typing()!);
    expect(selected()).toEqual([]);
  });

  it('goes when it is left with nothing in it, because nobody could find it again', async () => {
    const { container } = draw(box);
    fireEvent.doubleClick(boxOnPage(container));
    await userEvent.clear(typing()!);
    fireEvent.blur(typing()!);
    expect(elements()).toEqual([]);
  });

  it('can still be found while it is empty and not yet typed in', () => {
    // A box with no line in it would have no height to press.
    expect(draw({ ...box, text: '' }).drawn().textContent).toBe(' ');
  });

  it('stays open while its font is changed beside the page, and closes when the focus goes anywhere else', () => {
    const { container } = draw(box);
    const beside = document.createElement('button');
    beside.setAttribute('data-styles-typing', 'true');
    document.body.append(beside);
    fireEvent.doubleClick(boxOnPage(container));
    fireEvent.blur(typing()!, { relatedTarget: beside });
    expect(typing()).not.toBeNull();
    fireEvent.blur(typing()!, { relatedTarget: document.body });
    expect(typing()).toBeNull();
    expect(mine()).toMatchObject({ text: 'Hello' });
    beside.remove();
  });
});

describe('a picture on a page', () => {
  const shown = (over: object = {}) => {
    const { drawn } = draw({ type: 'image', x: 0, y: 0, w: 60, h: 120, assetId: 'a', ...over });
    act(() => openDocument.set({ assets: { a: { id: 'a', url: 'blob:picture' } as never } }));
    return drawn();
  };
  const picture = (turn?: number): CSSStyleDeclaration => shown({ turn }).querySelector('img')!.style;

  it('fills its box, and lies in it on its side when its page was turned', () => {
    expect(picture().transform).toBe('');
    expect(picture(90)).toMatchObject({ width: '240px', height: '120px', transform: 'translate(-50%, -50%) rotate(90deg)' });
    expect(picture(180)).toMatchObject({ width: '120px', height: '240px' });
  });

  it('is as faint as it was made, and is not dragged off the page as a file', () => {
    expect(shown()).toHaveStyle({ opacity: '1' });
    expect(shown({ opacity: 0.3 })).toHaveStyle({ opacity: '0.3' });
    expect(shown().querySelector('img')).toHaveAttribute('draggable', 'false');
    fireEvent.pointerDown(shown());
    expect(selected()).toEqual([1]);
  });

  it('keeps its place while its file is not there', () => {
    expect(shown({ assetId: 'gone' }).querySelector('img')).toBeNull();
  });
});

describe('a note', () => {
  const note = { type: 'note', x: 10, y: 20, text: '', color: '#fde047' };
  const comment = () => screen.queryByRole('textbox', { name: 'Comment' });

  it('is open to be written as soon as it is put down, and says what it holds once it is closed', async () => {
    const { drawn } = draw(note);
    expect(drawn()).toHaveAttribute('title', 'Empty note');
    expect(comment()).toHaveFocus();
    await userEvent.keyboard('Check this');
    fireEvent.blur(comment()!);
    expect(comment()).toBeNull();
    expect(drawn()).toHaveAttribute('title', 'Check this');
    expect(mine()).toMatchObject({ text: 'Check this' });
  });

  it('is opened again by pressing it twice, and closed with Escape', async () => {
    const { drawn } = draw({ ...note, text: 'Check this' });
    expect(comment()).toBeNull();
    fireEvent.pointerDown(drawn());
    expect(selected()).toEqual([1]);
    expect(drawn()).toHaveAttribute('data-selected');
    fireEvent.doubleClick(drawn());
    expect(comment()).toHaveFocus();
    await userEvent.type(comment()!, '!{Escape}');
    expect(comment()).toBeNull();
    expect(mine()).toMatchObject({ text: 'Check this!' });
  });

  it('is not dragged by its paper, where somebody selects words', () => {
    draw(note);
    fireEvent.pointerDown(comment()!);
    expect(selected()).toEqual([]);
  });

  it('takes back what was written in one step, however it was closed', async () => {
    const { drawn } = draw({ ...note, text: 'First' });
    for (const close of [() => fireEvent.blur(comment()!), () => userEvent.keyboard('{Escape}')]) {
      fireEvent.doubleClick(drawn());
      await userEvent.type(comment()!, ' and second');
      await close();
      expect(mine()).toMatchObject({ text: 'First and second' });
      undo();
      expect(mine()).toMatchObject({ text: 'First' });
    }
  });

  it('leaves nothing to undo when it was only read', () => {
    const { drawn } = draw({ ...note, text: 'First' });
    fireEvent.doubleClick(drawn());
    fireEvent.blur(comment()!);
    expect(openDocument.get().past).toEqual([]);
  });
});

describe('a link', () => {
  const link = { type: 'link', x: 10, y: 20, w: 30, h: 10 };

  it('says where it leads', () => {
    const { drawn } = draw({ ...link, target: { kind: 'url', url: 'https://example.com' } });
    expect(drawn()).toHaveAttribute('title', 'Links to https://example.com');
    expect(drawn().style).toMatchObject({ left: '20px', top: '40px', width: '60px', height: '20px' });
  });

  it('says the number its page has now', () => {
    const { drawn } = draw({ ...link, target: { kind: 'page', pageId: 'p2' } });
    expect(drawn()).toHaveAttribute('title', 'Links to page 2');
    act(() => openDocument.get().commit(s => ({ ...s, pages: s.pages.toReversed() })));
    expect(drawn()).toHaveAttribute('title', 'Links to page 1');
    act(() => openDocument.set({ pages: blankPages(1).map(page => ({ ...page, id: 'other' })) }));
    expect(drawn()).toHaveAttribute('title', 'The page this led to was deleted. Double-click to choose another.');
  });

  it('is selected by a press, and asked about by two', () => {
    const { drawn } = draw({ ...link, target: { kind: 'url', url: 'https://example.com' } });
    fireEvent.pointerDown(drawn());
    expect(drawn()).toHaveAttribute('data-selected');
    expect(useLinkDialog.getState().link).toBeNull();
    fireEvent.doubleClick(drawn());
    expect(useLinkDialog.getState().link).toMatchObject({ id: 1 });
  });
});
