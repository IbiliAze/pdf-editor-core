////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, dragOver, editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { editor, runCommand } from '../../workspace';
import ElementLayer from '../../workspace/presentation/ElementLayer';
import { useElementEvents } from '../../workspace/presentation/useElementEvents';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commentName, giveName, onNamed, useCommenting } from '../application/commenting';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { commentOf } from '../domain/comments';
////////////////////////////////////////////////////////////////////////////////////////??

/** The first page's elements, drawn and pressed as they are in the editor. */
const OnPage = () => {
  const page = useDocument(s => s.pages[0]);
  const all = useDocument(s => s.elements);
  const events = useElementEvents(page, useRef<HTMLCanvasElement>(null));
  return <ElementLayer page={page} elements={all} events={events} />;
};

const highlight = (more: object = {}) => ({ type: 'highlight', x: 20, y: 40, w: 60, h: 20, color: '#fde047', ...more });
const lines = (more: object = {}) => ({ type: 'linemark', kind: 'underline', rects: [{ x: 20, y: 40, w: 60, h: 20 }, { x: 20, y: 70, w: 30, h: 20 }], color: '#dc2626', ...more });
const draw = (...all: object[]) => {
  cleanup();
  editorWith(all.map((el, i) => element({ id: i + 1, pageId: 'p1', ...el })), blankPages(1));
  editor.set({ zoom: 1, tool: 'select' });
  return render(<OnPage />).container;
};
const paper = () => screen.queryByRole('textbox', { name: 'Comment' });
const yourName = () => screen.queryByRole('textbox', { name: 'Your name' });
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const said = (n = 0) => commentOf(elements()[n]);
const KEY = 'em-pdf-comment-name';

describe('a comment on a mark', () => {
  it('is offered on the one that was just drawn, and is written in one go', async () => {
    draw();
    act(() => {
      editor.set({ tool: 'highlight' });
      dragOver(openDocument.get().pages[0], [{ x: 20, y: 40 }, { x: 80, y: 60 }]);
    });
    await userEvent.click(button('Comment')!);
    expect(paper()).toHaveFocus();
    await userEvent.keyboard('Why this{Escape}');
    expect(paper()).toBeNull();
    expect(said()).toMatchObject({ text: 'Why this', at: expect.any(Number), name: expect.stringMatching(/./) });
    expect(button('Comment')).toBeNull();
    expect(button('Show the comment: Why this')).toBeInTheDocument();
  });

  it('is offered no longer once another tool is in hand', () => {
    draw();
    act(() => {
      editor.set({ tool: 'underline' });
      dragOver(openDocument.get().pages[0], [{ x: 20, y: 40 }, { x: 80, y: 60 }]);
    });
    expect(button('Comment')).toBeInTheDocument();
    act(() => editor.set({ tool: 'pen' }));
    expect(button('Comment')).toBeNull();
  });

  it('is offered on the one that is selected, and leads to the list when it is there', async () => {
    draw(highlight(), lines({ comment: { text: 'Here', at: 1, name: 'c' } }));
    act(() => editor.set({ selectedIds: [1] }));
    expect(button('Comment')).toBeInTheDocument();
    act(() => editor.set({ selectedIds: [2] }));
    expect(button('Comment')).toBeNull();
    await userEvent.click(button('Show comment')!);
    expect(editor.get().panel).toBe('comments');
    // The list has gone to it by itself, and the button would only lie on the words.
    expect(button('Show comment')).toBeNull();
  });

  it('is none when nothing was written, and leaves nothing to undo', async () => {
    draw(highlight());
    act(() => editor.set({ selectedIds: [1] }));
    await userEvent.click(button('Comment')!);
    await userEvent.keyboard('{Escape}');
    expect(said()).toBeUndefined();
    expect(openDocument.get().past).toEqual([]);
    expect(commentName()).toBeNull();
  });

  it('is gone with its last word, and is one step to undo', async () => {
    draw(highlight({ comment: { text: 'Hi', at: 1, name: 'c' } }));
    act(() => editor.set({ selectedIds: [1] }));
    act(() => runCommand('comment-selection'));
    await userEvent.clear(paper()!);
    await userEvent.type(paper()!, '  ');
    await userEvent.keyboard('{Escape}');
    expect(elements()[0]).not.toHaveProperty('comment');
    act(() => void openDocument.get().undo());
    expect(said()).toMatchObject({ text: 'Hi' });
  });

  it('is closed with Enter and a key beside it, by leaving it, and not while a letter is being put together', async () => {
    draw(highlight());
    act(() => editor.set({ selectedIds: [1] }));
    await userEvent.click(button('Comment')!);
    await userEvent.keyboard('One{Enter}two');
    expect(paper()).toHaveValue('One\ntwo');
    fireEvent.keyDown(paper()!, { key: 'Escape', isComposing: true });
    expect(paper()).toBeInTheDocument();
    fireEvent.keyDown(paper()!, { key: 'Enter', ctrlKey: true });
    expect(paper()).toBeNull();
    fireEvent.doubleClick(document.querySelector('[data-selected]')!);
    fireEvent.blur(paper()!, { relatedTarget: document.body });
    expect(paper()).toBeNull();
  });

  it('shows a sign beside the mark that is no stop on the way of the Tab key', () => {
    const container = draw(highlight({ comment: { text: 'Hi', at: 1, name: 'c' } }));
    const sign = button('Show the comment: Hi')!;
    expect(sign).toHaveAttribute('tabindex', '-1');
    expect(sign).toHaveAttribute('data-idle');
    act(() => editor.set({ tool: 'pen' }));
    expect(sign).not.toHaveAttribute('data-idle');
    fireEvent.click(sign);
    expect(editor.get().selectedIds).toEqual([1]);
    expect(container.querySelectorAll('button')).toHaveLength(1);
  });
});

describe('the paper of a comment', () => {
  const where = (el: object, zoom = 1) => {
    draw(el);
    act(() => {
      editor.set({ selectedIds: [1], zoom });
      useCommenting.setState({ writing: 1 });
    });
    const { left, top } = paper()!.closest('div')!.style;
    return [parseFloat(left), parseFloat(top)];
  };

  // The page is 400 wide and 300 high, and the paper 216 wide.
  it('lies beside what it is about, and always on the page', () => {
    giveName('Ada');
    expect(where(highlight())).toEqual([88, 40]);
    expect(where(highlight({ x: 300 }))).toEqual([300 - 8 - 216, 40]);
    expect(where(highlight({ x: 150, w: 100 }))).toEqual([150, 68]);
    expect(where(highlight({ x: 150, w: 100, y: 250 }))).toEqual([150, 250 - 8 - 104]);
    expect(where(highlight({ y: 280 }))).toEqual([88, 300 - 104 - 8]);
    expect(where(highlight(), 2)).toEqual([168, 80]);
  });
});

describe('the name that comments are signed with', () => {
  it('is asked once, beside the first comment, with what becomes of it', async () => {
    draw(highlight(), highlight({ y: 100 }));
    act(() => useCommenting.setState({ writing: 1 }));
    expect(yourName()).toHaveAccessibleDescription('It is written into the file with your comments, and kept in this browser.');
    await userEvent.type(paper()!, 'First');
    await userEvent.tab();
    expect(yourName()).toHaveFocus();
    expect(paper()).toBeInTheDocument();
    await userEvent.keyboard(' Ada {Enter}');
    expect(paper()).toBeNull();
    expect(said()).toMatchObject({ text: 'First', author: 'Ada' });
    expect(localStorage.getItem(KEY)).toBe('Ada');
    act(() => useCommenting.setState({ writing: 2 }));
    expect(yourName()).toBeNull();
    await userEvent.type(paper()!, 'Second{Escape}');
    expect(said(1)).toMatchObject({ author: 'Ada' });
  });

  it('may be left empty, and is not asked again then', async () => {
    draw(highlight());
    act(() => useCommenting.setState({ writing: 1 }));
    await userEvent.type(paper()!, 'First{Escape}');
    expect(said()).not.toHaveProperty('author');
    expect(localStorage.getItem(KEY)).toBe('');
    expect(commentName()).toBe('');
    act(() => useCommenting.setState({ writing: 1 }));
    expect(yourName()).toBeNull();
  });

  it('is told to whoever has something to sign, and signs what was written before without one', () => {
    const heard = vi.fn();
    onNamed(heard);
    draw(highlight({ comment: { text: 'Hi', at: 1, name: 'c' } }), highlight({ comment: { text: 'Ho', at: 1, name: 'd', author: 'Kim' } }));
    act(() => giveName('  '));
    expect(heard).not.toHaveBeenCalled();
    expect(said()).not.toHaveProperty('author');
    act(() => giveName(' Ada '));
    expect(heard).toHaveBeenCalledExactlyOnceWith('Ada');
    expect([said()?.author, said(1)?.author]).toEqual(['Ada', 'Kim']);
    // It is no change of the document that somebody would undo.
    expect(openDocument.get().past).toEqual([]);
  });

  it('does for as long as the tab is open where the browser keeps nothing', () => {
    draw();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(commentName()).toBeNull();
    act(() => giveName('Ada'));
    expect(commentName()).toBe('Ada');
  });
});

describe('a comment on the page', () => {
  it('is a note in the middle of it, open to be written', async () => {
    draw();
    act(() => {
      editor.set({ tool: 'pen' });
      runCommand('comment-page');
    });
    expect(elements()).toMatchObject([{ type: 'note', x: 190, y: 140, pageId: 'p1' }]);
    expect(editor.get().tool).toBe('select');
    expect(paper()).toHaveFocus();
    await userEvent.keyboard('A thought{Escape}');
    expect(said()).toMatchObject({ text: 'A thought' });
  });

  it('needs a document, and one on the selection needs one thing that takes it', () => {
    draw(highlight(), { type: 'shape', shape: 'rect', x: 1, y: 1, w: 9, h: 9, strokeWidth: 1, color: '#000000' });
    act(() => editor.set({ selectedIds: [1, 2] }));
    act(() => runCommand('comment-selection'));
    act(() => editor.set({ selectedIds: [2] }));
    act(() => runCommand('comment-selection'));
    expect(paper()).toBeNull();
    act(() => editor.set({ selectedIds: [1] }));
    act(() => runCommand('comment-selection'));
    expect(paper()).toBeInTheDocument();
  });
});

describe('a line under words, on its page', () => {
  it('is drawn at each row, and can be pressed on all of its box', () => {
    const container = draw(lines());
    const [first, second] = container.querySelectorAll('line');
    expect([first.getAttribute('y1'), second.getAttribute('x2')]).toEqual([String(40 + 20 * 0.88), '50']);
    fireEvent.pointerDown(container.querySelector('rect')!);
    expect(editor.get().selectedIds).toEqual([1]);
    fireEvent.doubleClick(container.querySelector('rect')!);
    expect(paper()).toBeInTheDocument();
  });

  it('is nothing without rows', () => {
    expect(draw(lines({ rects: [] })).querySelector('svg')).toBeNull();
  });
});

describe('a note with the tool that edits text in hand', () => {
  it('is selected, and the text under it is not meant', () => {
    const container = draw({ type: 'note', x: 10, y: 20, text: 'Look', color: '#fde047' });
    act(() => editor.set({ tool: 'edittext' }));
    fireEvent.pointerDown(container.firstElementChild!);
    expect(editor.get().selectedIds).toEqual([1]);
    expect(button('Show comment')).toBeInTheDocument();
  });
});
