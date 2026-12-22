////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { setDownloadGate } from '../../export';
import { saveFile } from '../../export/infrastructure/saveFile';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { deletePages, duplicatePages, extractPages, insertBlank, movePages, rotatePages, splitByRanges } from './pageActions';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../../export/infrastructure/saveFile', () => ({ saveFile: vi.fn() }));

const box = (id: number, pageId: string) => element({ id, type: 'whiteout', pageId, x: 10, y: 20, w: 30, h: 40 });
const edit = element({ id: 9, type: 'edit', pageId: 'p1', lineId: 'l1', text: 'new', bg: '#ffffff', color: '#000000' });
const ids = () => openDocument.get().pages.map(page => page.id);
const saved = () => vi.mocked(saveFile).mock.calls.map(([, name]) => name);

beforeEach(() => {
  editorWith([box(1, 'p1'), box(2, 'p2'), edit], blankPages(3));
  vi.mocked(saveFile).mockClear();
});

describe('turning pages', () => {
  it('takes along what was added, and has the text read again', () => {
    openDocument.set({ pageText: { p1: { lines: [], blocks: [] }, p2: { lines: [], blocks: [] } } });
    rotatePages(['p1'], 90);
    const [first, second] = openDocument.get().pages;
    expect(first).toMatchObject({ rotation: 90, width: 300, height: 400 });
    expect(second).toMatchObject({ rotation: 0, width: 400, height: 300 });
    expect(elements()).toEqual([{ ...box(1, 'p1'), x: 240, y: 10, w: 40, h: 30 }, box(2, 'p2'), edit]);
    expect(Object.keys(openDocument.get().pageText)).toEqual(['p2']);
  });

  it('is nothing without a page', () => {
    rotatePages([], 90);
    expect(openDocument.get().past).toEqual([]);
  });
});

describe('taking pages out', () => {
  it('takes what was added to them out too', () => {
    editor.set({ selectedIds: [1] });
    deletePages(['p1']);
    expect(ids()).toEqual(['p2', 'p3']);
    expect(elements()).toEqual([box(2, 'p2')]);
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('leaves the last page', () => {
    deletePages(['p1', 'p2', 'p3']);
    deletePages([]);
    expect(ids()).toHaveLength(3);
  });
});

describe('moving, copying and adding pages', () => {
  it('puts a page elsewhere', () => {
    movePages(['p1'], 3);
    expect(ids()).toEqual(['p2', 'p3', 'p1']);
  });

  it('puts a copy after each, with what was added to it and without what belongs to its own text', () => {
    duplicatePages(['p1', 'p3']);
    const [, copy] = openDocument.get().pages;
    expect(ids()).toEqual(['p1', copy.id, 'p2', 'p3', expect.any(String)]);
    expect(elements().slice(3)).toEqual([{ ...box(1, copy.id), id: expect.any(Number) }]);
    expect(editor.get().activePageId).toBe(ids()[4]);
  });

  it('copies nothing when nothing was chosen', () => {
    duplicatePages([]);
    expect(ids()).toHaveLength(3);
    expect(editor.get().activePageId).toBeNull();
  });

  it('puts an empty page after another, or at the end when that one is gone', () => {
    insertBlank('p1', 'same');
    expect(openDocument.get().pages[1]).toMatchObject({ source: { kind: 'blank' }, width: 400, height: 300 });
    expect(editor.get().activePageId).toBe(ids()[1]);
    insertBlank('gone', 'A4');
    insertBlank(null, 'Letter');
    expect(openDocument.get().pages.slice(-2)).toMatchObject([{ width: 595.28 }, { width: 612 }]);
  });
});

describe('downloading some of the pages', () => {
  it('makes one file of them, in the order they stand in', async () => {
    openDocument.set({ fileName: 'report' });
    await extractPages(['p3', 'p1']);
    expect(saved()).toEqual(['report-extract.pdf']);
    await extractPages(['gone']);
    expect(saved()).toHaveLength(1);
  });

  it('makes one for each range, or one for all, and says so when none matches', async () => {
    await splitByRanges('1 - 2, 3', true);
    expect(saved()).toEqual(['document-1-2.pdf', 'document-3.pdf']);
    await splitByRanges('1, 3', false);
    expect(saved()).toHaveLength(3);
    await splitByRanges('8-9', true);
    expect(editor.get().notice).toEqual({ type: 'error', msg: 'That page range did not match any pages.' });
  });

  it('waits at the gate like any other download', async () => {
    const open = setDownloadGate(async () => undefined);
    await extractPages(['p1']);
    open();
    expect(saved()).toEqual([]);
  });
});
