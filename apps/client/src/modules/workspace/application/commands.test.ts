////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { TASKS, type Task } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements, freshEditor } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commandFor, runCommand } from './commands';
import { editor } from './editorStore';
import { installContexts, registry } from './registry';
import { startTask } from './tasks';
////////////////////////////////////////////////////////////////////////////////////////??

const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w: 9, h: 9 });
const press = (key: string, held: { metaKey?: boolean; shiftKey?: boolean } = {}) => ({ key, metaKey: false, ctrlKey: false, shiftKey: false, ...held });
const ran = (key: string, held?: Parameters<typeof press>[1], typing = false) => commandFor(press(key, held), typing)?.id;

beforeEach(() => editorWith([box]));

describe('keys', () => {
  it('work only while there is something for them to do', () => {
    expect(ran('Delete')).toBeUndefined();
    editor.set({ selectedIds: [1] });
    expect([ran('Delete'), ran('Backspace'), ran('d', { metaKey: true }), ran('ArrowLeft'), ran('ArrowLeft', { shiftKey: true })]).toEqual([
      'remove',
      'remove',
      'duplicate',
      'nudge-left',
      'nudge-left-far',
    ]);
    expect(ran('z', { metaKey: true })).toBeUndefined();
    runCommand('remove');
    expect(ran('z', { metaKey: true })).toBe('undo');
  });

  it('are left to the text while somebody is typing, except the ones that are no typing', () => {
    editor.set({ selectedIds: [1] });
    expect(ran('Backspace', {}, true)).toBeUndefined();
    expect(ran('=', { metaKey: true }, true)).toBe('zoom-in');
    expect(ran('f', { metaKey: true }, true)).toBe('find');
  });

  it('ask for nothing of an editor with no document', () => {
    freshEditor();
    expect([ran('=', { metaKey: true }), ran('f', { metaKey: true })]).toEqual([undefined, undefined]);
  });
});

describe('commands', () => {
  it('do what they say', () => {
    editor.set({ selectedIds: [1] });
    for (const id of ['nudge-right', 'nudge-down-far', 'nudge-up']) runCommand(id);
    expect(elements()[0]).toMatchObject({ x: 11, y: 19 });
    runCommand('duplicate');
    expect(elements()).toHaveLength(2);
    runCommand('undo');
    runCommand('redo');
    expect(elements()).toHaveLength(2);
    editor.set({ selectedIds: [1] });
    runCommand('rest');
    expect(editor.get().selectedIds).toEqual([]);
    runCommand('zoom-in');
    runCommand('zoom-in');
    runCommand('zoom-out');
    expect(editor.get().zoom).toBe(1.25);
  });

  it('do nothing when they cannot, or when nobody knows them', () => {
    runCommand('remove');
    runCommand('make tea');
    expect(elements()).toEqual([box]);
  });

  it('have keys of their own', () => {
    const keys = registry().commands.flatMap(command => command.keys ?? []);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('what somebody came to do', () => {
  // A form's fields can be filled in whatever tool is in hand, so that one needs none.
  const OPENS: Record<Task, { tool?: string; panel?: string }> = {
    'edit-text': { tool: 'edittext' },
    'fill-form': {},
    sign: { tool: 'signature' },
    redact: { tool: 'redact' },
    merge: { panel: 'pages' },
    compress: {},
    convert: {},
    ocr: {},
    compare: {},
    comment: { panel: 'comments' },
    'create-form': { tool: 'field' },
    crop: { tool: 'crop' },
  };

  it('is each done by something, but for a form, whose fields are there to be filled in', () => {
    const { tools, panels, commands } = registry();
    const done = new Set([...tools, ...panels, ...commands].map(({ task }) => task));
    expect(TASKS.filter(task => !done.has(task))).toEqual(['fill-form']);
  });

  it.each(TASKS)('puts what does it in hand: %s', task => {
    editorWith([], blankPages(1));
    editor.set({ tool: 'select' });
    startTask(task);
    expect(editor.get()).toMatchObject({ tool: 'select', panel: null, ...OPENS[task] });
  });

  describe('that a command does', () => {
    const run = vi.fn();
    const needing = (enabled?: () => boolean) => {
      editorWith([], []);
      run.mockClear();
      installContexts([{ name: 'test', commands: [{ id: 'shrink', label: 'Shrink', task: 'merge', enabled, run }] }]);
    };

    it('is done at once when nothing is needed for it', () => {
      needing();
      startTask('merge');
      expect(run).toHaveBeenCalledOnce();
    });

    it('waits for the document that it needs, and is done once', () => {
      needing(() => openDocument.get().pages.length > 0);
      startTask('merge');
      openDocument.set({ fileName: 'not yet' });
      expect(run).not.toHaveBeenCalled();
      openDocument.set({ pages: blankPages(1) });
      openDocument.set({ pages: blankPages(2) });
      expect(run).toHaveBeenCalledOnce();
    });
  });
});

describe('the editor', () => {
  it('drops what was half done when another tool is taken, and not when the same is', () => {
    editor.set({ tool: 'select', selectedIds: [1] });
    editor.get().setTool('select');
    expect(editor.get().selectedIds).toEqual([1]);
    editor.get().setTool('pen');
    expect(editor.get()).toMatchObject({ tool: 'pen', selectedIds: [], liveDraw: null, marquee: null });
  });

  it('remembers which panel was open last, for when they are shown again', () => {
    editor.get().openPanel('pages');
    editor.get().openPanel('search');
    editor.get().openPanel(null);
    expect(editor.get()).toMatchObject({ panel: null, lastPanel: 'search' });
  });

  it('stops fitting the page to the window once somebody zooms', () => {
    editor.set({ fitMode: 'width' });
    editor.get().setZoom(2);
    expect(editor.get()).toMatchObject({ zoom: 2, fitMode: 'none' });
  });

  it('keeps the document in its own history, and none of this', () => {
    editor.get().setTool('pen');
    expect(openDocument.get().past).toEqual([]);
  });
});
