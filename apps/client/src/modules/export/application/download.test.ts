////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { addElement, editor, installContexts, type Contribution, type ExportOptions } from '../../workspace';
import { hasUnsavedWork } from '../../workspace/application/unsaved';
import { runCommand } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { download, setDownloadGate, useDownloads } from './download';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { saveFile } from '../infrastructure/saveFile';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../infrastructure/saveFile', () => ({ saveFile: vi.fn() }));

const write = vi.fn(async (_state: unknown, _options: ExportOptions) => new Uint8Array(7));
const commit = vi.fn(() => editor.set({ session: null }));
/** An editor that writes files of two kinds, and no real ones. */
const WRITER: Contribution = {
  name: 'writer',
  exporters: [
    { id: 'pdf', label: 'PDF', extension: 'pdf', mime: 'application/pdf', order: 1, write },
    { id: 'txt', label: 'Text', extension: 'txt', mime: 'text/plain', order: 2, write: async () => new Uint8Array(3) },
  ],
  sessions: [{ kind: 'element', commit }],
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

  it('has in it what was still being typed', async () => {
    editor.set({ session: { kind: 'element', id: 1 } });
    await download([{}]);
    expect(commit).toHaveBeenCalledOnce();
  });

  it('reads the pages first that never came into view, when a new file is written from them', async () => {
    await download([{}]);
    expect(Object.keys(openDocument.get().pageText)).toEqual(['p1', 'p2']);
  });

  it('counts as saved when it is all of the document, and not when it is a part', async () => {
    addElement(box);
    await download([{ pageIds: ['p2'] }]);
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

describe('the download dialog', () => {
  it('opens from the keyboard when there is something to download', () => {
    editorWith([], []);
    useDownloads.setState({ dialogOpen: false });
    runCommand('download');
    expect(useDownloads.getState().dialogOpen).toBe(false);
    editorWith();
    runCommand('download');
    expect(useDownloads.getState().dialogOpen).toBe(true);
  });
});
