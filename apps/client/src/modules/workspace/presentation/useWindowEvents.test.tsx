////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { renderHook } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
import { addElement } from '../application/elements';
import { installContexts } from '../application/registry';
import { markSaved } from '../application/unsaved';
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
});
