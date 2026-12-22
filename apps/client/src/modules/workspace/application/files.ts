////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, PasswordRequiredError } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AT_REST, editor } from './editorStore';
import { markSaved } from './unsaved';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { openingZoom } from '../domain/zoom';
////////////////////////////////////////////////////////////////////////////////////////??

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

/** Asks for the password when the file has one, and says so when it cannot be read. */
const guarded = async (file: File, failure: string, work: (password?: string) => Promise<void>, password?: string): Promise<void> => {
  try {
    await work(password);
    editor.set({ locked: null });
  } catch (error) {
    if (error instanceof PasswordRequiredError) {
      editor.set({ locked: { file, wrongPassword: error.wrongPassword, open: typed => guarded(file, failure, work, typed) } });
      return;
    }
    editor.set({ locked: null });
    editor.get().notify('error', `${failure}: ${error instanceof Error ? error.message : String(error)}`);
  }
};

/** Opens a PDF in place of what is open. */
export const openPdf = (file: File, available: number): Promise<void> => {
  editor.set({ notice: null });
  return guarded(file, 'Could not open PDF', async password => {
    const source = await openDocument.get().openFile(file, password);
    const [first] = openDocument.get().pages;
    editor.set({ ...AT_REST, activePageId: first?.id ?? null, ...(first ? { zoom: openingZoom(first.width, available) } : {}) });
    markSaved();
    if (source.xfaOnly) editor.get().notify('info', 'This is an XFA form. Its fields cannot be filled here, but everything else works.');
  });
};

/** Adds every page of another PDF after a page, or at the end. */
export const insertPdf = (file: File, afterPageId: string | null): Promise<void> =>
  guarded(file, `Could not add ${file.name}`, async password => {
    const added = await openDocument.get().addSource(file, afterPageId, password);
    editor.get().notify('success', `Added ${counted(added, 'page')} from ${file.name}.`);
  });
