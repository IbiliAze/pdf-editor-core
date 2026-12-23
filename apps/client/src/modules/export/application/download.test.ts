////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement } from '../../document';
import { addElement, editor, installContexts, type Contribution, type ExportOptions } from '../../workspace';
import { hasUnsavedWork } from '../../workspace/application/unsaved';
import { runCommand } from '../../workspace';
import { startTask } from '../../workspace/application/tasks';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { download, NothingToWrite, setDownloadGate, useDownloads } from './download';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { saveFile } from '../infrastructure/saveFile';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../infrastructure/saveFile', () => ({ saveFile: vi.fn() }));

const write = vi.fn(async (_state: unknown, _options: ExportOptions) => ({ bytes: new Uint8Array(7) }));
const commit = vi.fn(() => editor.set({ session: null }));
/** An editor that writes files of two kinds, and no real ones. */
const WRITER: Contribution = {
  name: 'writer',
  exporters: [
    { id: 'pdf', label: 'PDF', extension: 'pdf', mime: 'application/pdf', order: 1, whole: true, write },
    { id: 'txt', label: 'Text', extension: 'txt', mime: 'text/plain', order: 2, write: async () => ({ bytes: new Uint8Array(3) }) },
    {
      id: 'png',
      label: 'Pictures',
      extension: 'png',
      mime: 'image/png',
      order: 3,
      write: async () => ({ bytes: new Uint8Array(3), extension: 'zip', mime: 'application/zip' }),
    },
  ],
  sessions: [{ kind: 'element', commit }],
  elements: [{ type: 'edit', pageText: true, render: () => null, draw: async () => undefined }],
};
const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 });
const saved = () => vi.mocked(saveFile).mock.calls.map(([, name, mime]) => [name, mime]);

beforeEach(() => {
  editorWith([], blankPages(2));
  installContexts([WRITER]);
  vi.mocked(saveFile).mockClear();
  write.mockClear();
});

describe('a download', () => {
  it('is the whole document under its own name, and says so', async () => {
    openDocument.set({ fileName: 'letter' });
    await download([{}]);
    expect(saved()).toEqual([['letter.pdf', 'application/pdf']]);
    expect(editor.get().notice).toEqual({ type: 'success', msg: 'Downloaded letter.pdf.' });
    expect(useDownloads.getState().lastDownloadAt).toEqual(expect.any(Number));
  });

  it('can be named, and be of another kind', async () => {
    await download([{ fileName: 'notes', exporter: 'txt' }, {}]);
    expect(saved()).toEqual([
      ['notes.txt', 'text/plain'],
      ['document.pdf', 'application/pdf'],
    ]);
    expect(editor.get().notice?.msg).toBe('Downloaded 2 files.');
  });

  it('is called what was written, when that is not what was asked for', async () => {
    await download([{ fileName: 'pages', exporter: 'png' }]);
    expect(saved()).toEqual([['pages.zip', 'application/zip']]);
  });

  it('tells what writes it the name that was asked for, for what is inside a zip', async () => {
    openDocument.set({ fileName: 'letter' });
    await download([{ fileName: 'invoice' }]);
    await download([{}]);
    expect(write.mock.calls.map(([, { fileName }]) => fileName)).toEqual(['invoice', 'letter']);
  });

  it('says what there is to know of the file, once', async () => {
    write.mockImplementationOnce(async (_state, { tell }) => {
      tell?.('It is smaller now.');
      tell?.('It is smaller now.');
      tell?.('A letter is missing.');
      return { bytes: new Uint8Array(7) };
    });
    await download([{ fileName: 'letter' }]);
    expect(editor.get().notice).toEqual({ type: 'success', msg: 'Downloaded letter.pdf. It is smaller now. A letter is missing.' });
  });

  it('is no plain success when something is missing from it', async () => {
    write.mockImplementationOnce(async (_state, { tell }) => {
      tell?.('A letter is missing.', true);
      return { bytes: new Uint8Array(7) };
    });
    await download([{ fileName: 'letter' }]);
    expect(editor.get().notice).toEqual({ type: 'error', msg: 'Downloaded letter.pdf. A letter is missing.' });
  });

  it('has in it what was still being typed', async () => {
    editor.set({ session: { kind: 'element', id: 1 } });
    await download([{}]);
    expect(commit).toHaveBeenCalledOnce();
  });

  it('reads the pages first that never came into view, when a new file is written from them', async () => {
    await download([{}]);
    expect(Object.keys(openDocument.get().pageText)).toEqual(['p1', 'p2']);
  });

  describe('that keeps the original file', () => {
    const asOneFile = (elements: EditorElement[] = []) => {
      editorWith(
        elements,
        blankPages(3).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex } })),
      );
      installContexts([WRITER]);
      openDocument.set({ sources: { d: { pageCount: 3, pdfjs: { getPage: () => Promise.reject(new Error('not needed')) } } as never } });
    };
    const read = () => Object.keys(openDocument.get().pageText);

    it('reads the pages whose text was changed, because that is written over the line it stood in', async () => {
      asOneFile([element({ id: 1, type: 'edit', pageId: 'p2', lineId: 'p2:1', text: 'New' })]);
      await download([{}]);
      expect(read()).toEqual(['p2']);
    });

    it('reads all of them when a form was filled in, because an answer goes into a field that was found on a page', async () => {
      asOneFile();
      openDocument.get().setFormValue('tier', 'b');
      await download([{}]);
      expect(read()).toEqual(['p1', 'p2', 'p3']);
    });

    it('reads none when nothing needs it', async () => {
      asOneFile([box]);
      await download([{}]);
      expect(read()).toEqual([]);
    });
  });

  it('does not count as saved what was added while the file was being written', async () => {
    addElement(box);
    write.mockImplementationOnce(async () => {
      addElement({ ...box, id: 2 });
      return { bytes: new Uint8Array(7) };
    });
    await download([{}]);
    expect(hasUnsavedWork()).toBe(true);
  });

  it('counts as saved when it is all of the document, and not when it is a part or only its words', async () => {
    addElement(box);
    await download([{ pageIds: ['p2'] }]);
    expect(hasUnsavedWork()).toBe(true);
    await download([{ exporter: 'txt' }]);
    expect(hasUnsavedWork()).toBe(true);
    await download([{}]);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('does not count as saved when it was laid out for one use', async () => {
    installContexts([
      WRITER,
      {
        name: 'printer',
        downloadFields: [{ name: 'sheets', order: 1, exporters: ['pdf'], Component: () => null, isForOneUse: options => 'sheets' in options }],
      },
    ]);
    addElement(box);
    await download([{ sheets: { layout: 'booklet', paper: 'a4' } } as never]);
    expect(hasUnsavedWork()).toBe(true);
    await download([{}]);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('says what went wrong, and tells the gate of no file', async () => {
    write.mockRejectedValueOnce(new Error('Page 1 could not be read.')).mockRejectedValueOnce('no reason');
    const heard: unknown[] = [];
    const open = setDownloadGate(async run => {
      heard.push(await run());
    });
    await download([{}]);
    expect(editor.get().notice).toEqual({ type: 'error', msg: 'Export failed: Page 1 could not be read.' });
    await download([{}]);
    expect(editor.get().notice?.msg).toBe('Export failed: no reason');
    await download([{ pageIds: ['p2'] }]);
    open();
    expect(heard).toEqual([[], [], [{ fileName: 'document.pdf', pageCount: 1, byteSize: 7 }]]);
  });
});

describe('a file of words', () => {
  const words = vi.fn(async (_state: unknown, _options: ExportOptions) => ({ bytes: new Blob(['ab']) }));
  beforeEach(() => {
    editorWith(
      [],
      blankPages(3).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex } })),
    );
    openDocument.set({ sources: { d: { pageCount: 3, pdfjs: { getPage: () => Promise.reject(new Error('blank')) } } as never } });
    installContexts([{ name: 'words', exporters: [{ id: 'words', label: '', extension: 'txt', mime: '', order: 1, readsPages: true, write: words }] }]);
  });

  it('is made of the pages that are asked for, each of them read, and of no other', async () => {
    let told: unknown;
    const open = setDownloadGate(async run => {
      told = await run();
    });
    await download([{ pageIds: ['p3', 'p1'] }]);
    open();
    expect(Object.keys(openDocument.get().pageText).sort()).toEqual(['p1', 'p3']);
    expect(told).toEqual([{ fileName: 'document.txt', pageCount: 2, byteSize: 2 }]);
  });

  it('says that there is nothing to write, and that is no fault', async () => {
    words.mockRejectedValueOnce(new NothingToWrite('No table was found.'));
    vi.mocked(saveFile).mockClear();
    await download([{}]);
    expect(editor.get().notice).toEqual({ type: 'info', msg: 'No table was found.' });
    expect(saveFile).not.toHaveBeenCalled();
  });
});

describe('a download that takes long', () => {
  /** Writes in steps, each when it is told to. */
  const inSteps = () => {
    const steps: (() => void)[] = [];
    write.mockImplementationOnce(async (_state, { onProgress }) => {
      for (const done of [0.25, 0.5]) {
        onProgress?.(`At ${done}`, done);
        await new Promise<void>(resolve => steps.push(resolve));
      }
      onProgress?.('At the end', 1);
      return { bytes: new Uint8Array(7) };
    });
    return async () => {
      steps.pop()?.();
      await vi.advanceTimersByTimeAsync(0);
    };
  };
  const shown = () => {
    const { underway } = useDownloads.getState();
    return underway && [underway.message, underway.done];
  };
  beforeEach(() => vi.useFakeTimers());

  it('says how far it is, in place of the notice, and only once it takes long', async () => {
    const step = inSteps();
    const whole = download([{ fileName: 'letter' }]);
    await vi.advanceTimersByTimeAsync(500);
    expect(shown()).toBeNull();
    expect(editor.get().notice?.msg).toBe('Preparing your download…');
    await vi.advanceTimersByTimeAsync(500);
    expect(shown()).toEqual(['At 0.25', 0.25]);
    expect(editor.get().notice).toBeNull();
    await step();
    expect(shown()).toEqual(['At 0.5', 0.5]);
    await step();
    await whole;
    expect(shown()).toBeNull();
    expect(editor.get().notice?.msg).toBe('Downloaded letter.pdf.');
  });

  it('is counted over all the files', async () => {
    const [step, whole] = [inSteps(), download([{}, {}])];
    await vi.advanceTimersByTimeAsync(1000);
    expect(shown()).toEqual(['At 0.25', 0.125]);
    await step();
    await step();
    await whole;
  });

  it('can be stopped, and leaves no file', async () => {
    const [step, whole] = [inSteps(), download([{}])];
    await vi.advanceTimersByTimeAsync(1000);
    useDownloads.getState().underway?.stop();
    await step();
    await whole;
    expect(saveFile).not.toHaveBeenCalled();
    expect(shown()).toBeNull();
    expect(editor.get().notice).toEqual({ type: 'info', msg: 'The download was stopped.' });
  });
});

describe('the download dialog', () => {
  it('opens from the keyboard when there is something to download', () => {
    editorWith([], []);
    useDownloads.setState({ dialogOpen: false });
    runCommand('download');
    expect(useDownloads.getState().dialogOpen).toBe(false);
    editorWith();
    runCommand('download');
    expect(useDownloads.getState()).toMatchObject({ dialogOpen: true, startWith: {} });
  });

  it('opens with the file made smaller for who came for that, once there is a document', () => {
    editorWith([], []);
    useDownloads.setState({ dialogOpen: false });
    startTask('compress');
    expect(useDownloads.getState().dialogOpen).toBe(false);
    openDocument.set({ pages: blankPages(1) });
    expect(useDownloads.getState()).toMatchObject({ dialogOpen: true, startWith: { options: { smaller: 'medium' } } });
  });
});
