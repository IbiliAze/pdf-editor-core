////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, PasswordRequiredError, windowOf, type StoredDocument } from '../../document';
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

let field: (() => void) | null = null;

/** The shell lends its field for a file, so that a command can ask for one as its button does. Answers how to take it back. */
export const lendFileField = (ask: () => void): (() => void) => {
  field = ask;
  return () => {
    field = null;
  };
};

/** Asks which PDF to open. */
export const choosePdf = (): void => field?.();

let desk = (): number => 0;

/** The shell lends its desk: it makes room for a document, and tells how wide a page can be shown. Answers how to take it back. */
export const lendDesk = (makeRoom: () => number): (() => void) => {
  desk = makeRoom;
  return () => {
    desk = () => 0;
  };
};

/** Shows what was opened from its first page, as large as there is room for, with nothing selected. */
const showFromStart = (available: number): void => {
  const [first] = openDocument.get().pages;
  editor.set({ ...AT_REST, introduced: editor.get().tool, activePageId: first?.id ?? null, ...(first ? { zoom: openingZoom(windowOf(first).w, available) } : {}) });
};

/** Opens a document that was put away, in place of what is open, and shows it as one from a file is shown. */
export const openStored = async (stored: StoredDocument): Promise<void> => {
  editor.set({ notice: null });
  const available = desk();
  await openDocument.get().openStored(stored);
  showFromStart(available);
};

/** Opens a PDF in place of what is open. */
export const openPdf = (file: File, available: number): Promise<void> => {
  editor.set({ notice: null });
  return guarded(file, 'Could not open PDF', async password => {
    const source = await openDocument.get().openFile(file, password);
    showFromStart(available);
    markSaved();
    if (source.xfaOnly) editor.get().notify('info', 'This is an XFA form. Its fields cannot be filled here, but everything else works.');
  });
};

/** Adds every page of another PDF after a page, or at the end. */
export const insertPdf = (file: File, afterPageId: string | null): Promise<void> =>
  guarded(file, `Could not add ${file.name}`, async password => {
    const added = await openDocument.get().addSource(file, afterPageId, password);
    if (added) editor.get().notify('success', `Added ${counted(added, 'page')} from ${file.name}.`);
  });
