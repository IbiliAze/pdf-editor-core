////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { fireEvent, renderHook } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
import { addElement } from '../application/elements';
import { installContexts } from '../application/registry';
import { markKept, markSaved } from '../application/unsaved';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useWindowEvents } from './useWindowEvents';
////////////////////////////////////////////////////////////////////////////////////////??

describe('leaving the editor', () => {
  const isHeldBack = (): boolean => {
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
  };

  it('is held back for what is still being typed, and for nothing when all is saved', () => {
    editorWith();
    const commit = () => {
      editor.set({ session: null });
      addElement(element({ id: 1, type: 'edit', pageId: 'p1' }));
    };
    installContexts([{ name: 'typing', sessions: [{ kind: 'line', commit }] }]);
    renderHook(useWindowEvents);
    markSaved();
    expect(isHeldBack()).toBe(false);
    editor.set({ session: { kind: 'line' } as never });
    expect(isHeldBack()).toBe(true);
  });

  it('is held back for what is being typed beside the pages, which goes on when somebody stays', () => {
    editorWith();
    let words: string | null = null;
    const commit = vi.fn();
    installContexts([
      { name: 'beside', typing: { called: 'a reply', now: () => words, onChange: () => () => undefined, commit, takeBack: async () => undefined } },
    ]);
    renderHook(useWindowEvents);
    markSaved();
    expect(isHeldBack()).toBe(false);
    words = 'Half';
    expect(isHeldBack()).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    // As far as it is kept in this browser nothing is lost.
    markKept(null, { beside: 'Half' });
    expect(isHeldBack()).toBe(false);
    words = 'Half a';
    expect(isHeldBack()).toBe(true);
  });
});

describe('a key that is pressed', () => {
  const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w: 90, h: 40 });
  const zoomIn = { key: '=', ctrlKey: true };

  beforeEach(() => {
    editorWith([box]);
    editor.set({ selectedIds: [1] });
    renderHook(useWindowEvents);
  });
  afterEach(() => document.body.replaceChildren());

  const inside = (html: string): Element => {
    document.body.innerHTML = html;
    return document.body.querySelector('[data-here]')!;
  };

  it('belongs to a field while somebody types in it, but for those that make the page larger', () => {
    const field = inside('<input data-here />');
    expect(fireEvent.keyDown(field, { key: 'Backspace' })).toBe(true);
    expect(elements()).toHaveLength(1);
    expect(fireEvent.keyDown(field, zoomIn)).toBe(false);
    expect(editor.get().zoom).toBe(1.25);
  });

  it('is left alone when something else has dealt with it', () => {
    const here = inside('<div data-here></div>');
    here.addEventListener('keydown', event => event.preventDefault());
    fireEvent.keyDown(here, { key: 'Delete' });
    expect(elements()).toHaveLength(1);
  });

  it('changes nothing behind a dialog or from a menu, and does not reach the browser either', () => {
    const inMenu = inside('<div role="menu"><button data-here></button></div>');
    expect(fireEvent.keyDown(inMenu, { key: 'Delete' })).toBe(true);
    expect(fireEvent.keyDown(inMenu, zoomIn)).toBe(false);
    const behind = inside('<div data-here></div><section aria-modal="true"></section>');
    fireEvent.keyDown(behind, { key: 'Delete' });
    expect(elements()).toHaveLength(1);
    expect(editor.get().zoom).toBe(1);
  });
});
