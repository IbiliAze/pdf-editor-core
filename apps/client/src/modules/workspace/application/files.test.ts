////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from '@cantoo/pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { fileOf, installEngine, written } from '../../../test/engine';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from './editorStore';
import { addElement } from './elements';
import { insertPdf, lendDesk, openPdf, openStored } from './files';
import { hasUnsavedWork, markSaved } from './unsaved';
////////////////////////////////////////////////////////////////////////////////////////??

const letter = async (pages = 1) => (await written(Array.from({ length: pages }, () => ({ lines: [] })))).save();
const locked = async (): Promise<File> => {
  const doc = await PDFDocument.load(await letter());
  doc.encrypt({ userPassword: 'open sesame', ownerPassword: 'owner' });
  return fileOf(await doc.save(), 'locked.pdf');
};
const { get } = editor;
const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 });

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('opening a PDF', () => {
  it('shows its first page as large as there is room for, with nothing selected', async () => {
    editor.set({ selectedIds: [4], notice: { type: 'error', msg: 'old' } });
    await openPdf(fileOf(await letter()), 300);
    const [page] = openDocument.get().pages;
    expect(get()).toMatchObject({ activePageId: page.id, zoom: 0.75, selectedIds: [], notice: null, locked: null });
  });

  it('asks for a password until it is the right one', async () => {
    await openPdf(await locked(), 300);
    expect(get().locked).toMatchObject({ wrongPassword: false });
    await get().locked?.open('open barley');
    expect(get().locked).toMatchObject({ wrongPassword: true });
    await get().locked?.open('open sesame');
    expect(get().locked).toBeNull();
    expect(openDocument.get().pages).toHaveLength(1);
  });

  it('says so when the file is no PDF', async () => {
    await openPdf(fileOf(new Uint8Array([1, 2, 3])), 300);
    expect(get().notice).toMatchObject({ type: 'error', msg: expect.stringMatching(/^Could not open PDF: /) });
  });

  it('says what cannot be done with an XFA form', async () => {
    vi.spyOn(openDocument.get(), 'openFile').mockResolvedValue({ xfaOnly: true } as never);
    await openPdf(fileOf(await letter()), 300);
    expect(get().notice).toMatchObject({ type: 'info', msg: expect.stringContaining('XFA') });
  });
});

describe('opening a document that was put away', () => {
  const stored = async () => ({
    documentId: 'd1',
    fileName: 'lease',
    sources: [{ id: 'src-1', name: 'lease', bytes: (await letter()).slice().buffer, pageCount: 1, encrypted: false }],
    assets: [],
    snapshot: {
      pages: [
        { id: 'p7', source: { kind: 'pdf' as const, docId: 'src-1', pageIndex: 0 }, intrinsicRotation: 0, rotation: 0 as const, width: 400, height: 300 },
      ],
    },
  });

  it('shows it as one from a file is shown, on the desk as it is then', async () => {
    const takeBack = lendDesk(() => 300);
    editor.set({ selectedIds: [4], notice: { type: 'error', msg: 'old' } });
    await openStored(await stored());
    expect(openDocument.get()).toMatchObject({ documentId: 'd1', fileName: 'lease' });
    expect(get()).toMatchObject({ activePageId: 'p7', zoom: 0.75, selectedIds: [], notice: null });
    takeBack();
    await openStored(await stored());
    expect(get().zoom).not.toBe(0.75);
  });

  it('leaves the open one where it is when it cannot be read', async () => {
    await openPdf(fileOf(await letter(2)), 300);
    const { pages } = openDocument.get();
    const broken = await stored();
    broken.sources[0].bytes = new ArrayBuffer(9);
    await expect(openStored(broken)).rejects.toThrow();
    expect(openDocument.get().pages).toBe(pages);
    expect(openDocument.get().loading).toBeFalsy();
  });
});

describe('adding a PDF', () => {
  beforeEach(async () => openPdf(fileOf(await letter()), 300));

  it('says how many pages came', async () => {
    await insertPdf(fileOf(await letter(2), 'two.pdf'), null);
    expect(get().notice).toEqual({ type: 'success', msg: 'Added 2 pages from two.pdf.' });
    await insertPdf(fileOf(await letter(), 'one.pdf'), null);
    expect(get().notice).toEqual({ type: 'success', msg: 'Added 1 page from one.pdf.' });
  });

  it('says nothing of pages that came too late for the document they were for', async () => {
    const adding = insertPdf(fileOf(await letter(2), 'late.pdf'), null);
    await openPdf(fileOf(await letter(), 'other.pdf'), 300);
    await adding;
    expect(openDocument.get()).toMatchObject({ fileName: 'other', pages: [expect.anything()] });
    expect(get().notice).toBeNull();
  });

  it('asks for the password of a file that has one, and says so when a file cannot be read', async () => {
    await insertPdf(await locked(), null);
    await get().locked?.open('open sesame');
    expect(openDocument.get().pages).toHaveLength(2);
    vi.spyOn(openDocument.get(), 'addSource').mockRejectedValue('no reason');
    await insertPdf(fileOf(await letter(), 'odd.pdf'), null);
    expect(get().notice).toEqual({ type: 'error', msg: 'Could not add odd.pdf: no reason' });
  });
});

describe('work that is not in a file yet', () => {
  it('is whatever changed since the document was opened or saved', async () => {
    expect(hasUnsavedWork()).toBe(false);
    await openPdf(fileOf(await letter()), 300);
    expect(hasUnsavedWork()).toBe(false);
    addElement(box);
    expect(hasUnsavedWork()).toBe(true);
    openDocument.get().undo();
    expect(hasUnsavedWork()).toBe(false);
    openDocument.get().redo();
    markSaved();
    expect(hasUnsavedWork()).toBe(false);
  });
});
