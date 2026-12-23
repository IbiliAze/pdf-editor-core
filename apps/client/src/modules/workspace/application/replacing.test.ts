////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { addElement } from './elements';
import { installContexts } from './registry';
import { beforeReplacing, setKeeper, useReplacing } from './replacing';
import { hasUnsavedWork, markKept, markSaved } from './unsaved';
////////////////////////////////////////////////////////////////////////////////////////??

const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 });
const now = () => openDocument.get().snapshot();

beforeEach(() => {
  editorWith();
  markSaved();
  markKept(null);
  useReplacing.setState({ go: null });
});

describe('work that is kept in this browser', () => {
  it('is not lost by closing, until it is changed again or kept no more', () => {
    addElement(box);
    expect(hasUnsavedWork()).toBe(true);
    markKept(now());
    expect(hasUnsavedWork()).toBe(false);
    addElement({ ...box, id: 2 });
    expect(hasUnsavedWork()).toBe(true);
    openDocument.get().undo();
    expect(hasUnsavedWork()).toBe(false);
    markKept(null);
    expect(hasUnsavedWork()).toBe(true);
  });
});

describe('another document in the place of this one', () => {
  it('comes at once when nothing is lost by it', () => {
    const go = vi.fn();
    void beforeReplacing(go);
    expect(go).toHaveBeenCalledOnce();
  });

  it('waits for an answer when there is work that is nowhere else', async () => {
    const go = vi.fn();
    addElement(box);
    await beforeReplacing(go);
    expect(go).not.toHaveBeenCalled();
    expect(useReplacing.getState().go).toBe(go);
  });

  it('comes once the work is kept, with what was still being typed', async () => {
    const stop = setKeeper(async () => markKept(now()));
    installContexts([
      {
        name: 'typing',
        sessions: [
          {
            kind: 'line',
            commit: () => {
              editor.set({ session: null });
              addElement(box);
            },
          },
        ],
      },
    ]);
    editor.set({ session: { kind: 'line' } as never });
    const go = vi.fn();
    await beforeReplacing(go);
    expect(go).toHaveBeenCalledOnce();
    expect(now().elements).toEqual([box]);
    stop();
    addElement({ ...box, id: 2 });
    await beforeReplacing(go);
    expect(go).toHaveBeenCalledOnce();
  });

  it('leaves what is being typed beside the pages unfinished, and asks when that is kept nowhere', async () => {
    const commit = vi.fn();
    installContexts([
      { name: 'beside', typing: { called: 'a reply', now: () => 'Half', onChange: () => () => undefined, takeBack: async () => undefined, commit } },
    ]);
    const go = vi.fn();
    await beforeReplacing(go);
    expect(go).not.toHaveBeenCalled();
    expect(useReplacing.getState()).toEqual({ go, lost: { hasChanges: false, typed: ['a reply'] } });
    addElement(box);
    await beforeReplacing(go);
    expect(useReplacing.getState().lost).toEqual({ hasChanges: true, typed: ['a reply'] });
    // It was kept, and the document after that was not.
    markKept(null, { beside: 'Half' });
    await beforeReplacing(go);
    expect(useReplacing.getState().lost).toEqual({ hasChanges: true, typed: [] });
    const stop = setKeeper(async () => markKept(now(), { beside: 'Half' }));
    await beforeReplacing(go);
    stop();
    expect(go).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
  });
});
