////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate } from '../../../test/comments';
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type Page } from '../../document';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useReview } from '../application/comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FileComment } from '../domain/fileComments';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CommentLayer from './CommentLayer';
////////////////////////////////////////////////////////////////////////////////////////??

const page: Page = { ...blankPages(1)[0], source: { kind: 'pdf', docId: 'd', pageIndex: 0 } };
/** What every layer of a page is given, and this one has no use for. */
const REST = { index: 0, elements: [], canvasRef: { current: null } };
const comment = (name: string, more: Partial<FileComment> = {}): FileComment => ({
  name,
  subtype: 'Text',
  author: 'Sam',
  text: name,
  rect: [50, 200, 90, 220],
  ...more,
});

const show = (comments: FileComment[], zoom = 1) => {
  editorWith([], [page]);
  editor.set({ zoom, tool: 'select' });
  useReview.setState({ read: { 'd/0': { comments, view: [0, 0, 400, 300], unit: 1 } } });
  return render(<CommentLayer page={page} {...REST} />).container;
};
const signs = () => screen.queryAllByRole('button');

describe('the sign of a comment on its page', () => {
  it('is a note where the file draws none, what the file draws, and a bubble at a mark', () => {
    show([comment('a', { color: '#ff0000' }), comment('b', { hasLook: true }), comment('c', { subtype: 'Highlight', hasLook: true })], 2);
    const [note, over, badge] = signs();
    expect(note.style).toMatchObject({ left: '100px', top: '160px', width: '40px', height: '40px', background: 'rgb(255, 0, 0)' });
    expect(over.style).toMatchObject({ left: '100px', top: '160px', width: '80px', height: '40px' });
    expect(badge.style).toMatchObject({ left: '180px', top: '160px' });
    expect(badge.style.getPropertyValue('--badge')).toBe('20px');
    expect(signs().map(sign => [sign.dataset.as, sign.getAttribute('aria-label'), sign.tabIndex])).toEqual([
      ['note', 'Show the comment by Sam: a', -1],
      ['over', 'Show the comment by Sam: b', -1],
      ['badge', 'Show the comment by Sam: c', -1],
    ]);
  });

  it('is not there for what says nothing, says it on the page, or is hidden', () => {
    show([
      comment('a', { subtype: 'Highlight', text: ' ' }),
      comment('b', { subtype: 'FreeText' }),
      comment('c', { isHidden: true }),
      comment('d', { subtype: 'Highlight', text: '' }),
      comment('e', { answers: 'd' }),
    ]);
    expect(signs()).toHaveLength(1);
  });

  it('leads to the comment in the list, and is out of the way of a tool that draws', () => {
    show([comment('a')]);
    const [sign] = signs();
    const pressed = vi.fn();
    window.addEventListener('pointerdown', pressed);
    fireEvent.pointerDown(sign);
    window.removeEventListener('pointerdown', pressed);
    expect(pressed).not.toHaveBeenCalled();
    fireEvent.click(sign);
    expect(editor.get().panel).toBe('comments');
    expect(useReview.getState()).toMatchObject({ chosen: 'd/0/a', wantsFocus: true });
    expect(sign).toHaveAttribute('data-idle');
    act(() => editor.set({ tool: 'redact' }));
    expect(sign).not.toHaveAttribute('data-idle');
  });

  it('is paler once the comment is resolved, and gone once it is removed', () => {
    show([comment('a')]);
    expect(signs()[0]).not.toHaveAttribute('data-resolved');
    act(() => openDocument.get().setParts({ review: { 'd/0': { threads: { a: { states: [{ name: 's', state: 'Completed', at: 1 }] } } } } }));
    expect(signs()[0]).toHaveAttribute('data-resolved');
    act(() => openDocument.get().setParts({ removedComments: { 'd/0': ['a'] } }));
    expect(signs()).toEqual([]);
  });

  it('is on a page three hundred times at the most', () => {
    show(Array.from({ length: 400 }, (_, i) => comment(`c${i}`)));
    expect(signs()).toHaveLength(300);
  });

  it('is ringed on the page while its comment is looked at in the list', () => {
    const container = show([
      comment('a', {
        subtype: 'Underline',
        hasLook: true,
        areas: [
          [50, 200, 90, 220],
          [50, 180, 60, 190],
        ],
      }),
    ]);
    act(() => useReview.setState({ chosen: 'd/0/a' }));
    expect(container.querySelectorAll('div')).toHaveLength(0);
    act(() => editor.get().openPanel('comments'));
    expect([...container.querySelectorAll('div')].map(({ style }) => [style.left, style.top, style.width])).toEqual([
      ['50px', '80px', '40px'],
      ['50px', '110px', '10px'],
    ]);
  });
});

describe('a page that comes into view', () => {
  it('has its comments read from the file', async () => {
    freshEditor();
    installEngine();
    const doc = await PDFDocument.create();
    annotate(doc.addPage([400, 300]), { Subtype: 'Text', T: 'Sam', Contents: 'From the file' });
    await openBytes(await doc.save());
    const First = () => <CommentLayer page={useDocument(s => s.pages[0])} {...REST} />;
    render(<First />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Show the comment by Sam: From the file' })).toBeInTheDocument());
  });
});
