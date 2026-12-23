////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { documentName } from '../../document';
import { beforeReplacing, editor, markSaved, openStored, takeBackTyped } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { changed, expectDocument, expectNoLonger, forget, forgotten, inTurn, keepOpen, tellTabs } from './keeping';
import { library } from './library';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { documentFrom, newestFirst, recentOf, type KeptRecord, type RecentDocument } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { chooseKeeping } from '../infrastructure/choice';
import { holdDocument } from '../infrastructure/documentLock';
import { listRecords, readDocument, removeDocuments, removeEverything } from '../infrastructure/libraryDb';
////////////////////////////////////////////////////////////////////////////////////////??

/** How often the list was asked for. An answer that comes after a newer question is out of date. */
let asked = 0;

/** Reads the list again. A browser that keeps nothing has an empty one, and says why. */
export const refreshRecent = async (): Promise<void> => {
  asked += 1;
  const mine = asked;
  const read = await listRecords().catch(() => null);
  if (mine !== asked) return;
  const recent = [...(read ?? [])].map(([id, record]) => recentOf(id, record)).sort(newestFirst);
  library.set({ recent, isBlocked: read === null });
};

/** Another name for a copy, so that the two can be told apart in the list. */
const copyOf = (name: string): string => `${name.replace(/ \(copy\)$/, '')} (copy)`;

const reopen = async ({ id, name }: RecentDocument): Promise<void> => {
  // What was open until a moment ago may still be on its way into the browser.
  await inTurn(async () => undefined);
  const held = await holdDocument(id);
  const isCopy = held === null;
  const documentId = isCopy ? documentName() : id;
  const release = held ?? (await holdDocument(documentId)) ?? (() => undefined);
  try {
    const { record, snapshot, bytesOf } = await readDocument(id);
    const stored = documentFrom(record, snapshot, bytesOf);
    if (!stored) throw new Error('Something is missing.');
    const { work, picture, typed = null } = record as KeptRecord;
    expectDocument(documentId, {
      before: work,
      picture,
      typed,
      // A copy is written whole, as something new.
      stored: isCopy ? null : new Set([...stored.sources, ...stored.assets].map(file => file.id)),
      release,
    });
    await openStored({ ...stored, documentId, fileName: isCopy ? copyOf(stored.fileName) : stored.fileName });
    if (work !== 'here') markSaved();
    await takeBackTyped(typed);
    library.set({ dialogOpen: false });
    if (isCopy) editor.get().notify('info', `“${name}” is open in another tab, so this is a copy. What you change here does not change the other one.`);
  } catch {
    expectNoLonger(documentId);
    release();
    editor.get().notify('error', `“${name}” could not be opened: part of what was kept of it is missing or damaged. Open the file itself instead.`);
    await refreshRecent();
  }
};

let isOpening = false;

/** Opens a document again as it was when it was kept last. A second press while that goes on asks for nothing more. */
export const openRecent = (document: RecentDocument): Promise<void> =>
  beforeReplacing(() => {
    if (isOpening) return;
    isOpening = true;
    void reopen(document).finally(() => {
      isOpening = false;
    });
  });

/** What was asked to go has to be gone. When it is not, that is said. */
const removing = async (ids: readonly string[] | 'all', remove: () => Promise<void>): Promise<void> => {
  forget(ids);
  try {
    await inTurn(async () => {
      await remove();
      forgotten(ids);
    });
    changed({ removed: ids });
  } catch {
    editor.get().notify('error', 'That could not be removed from this browser. Try again, or clear the data of this site in your browser’s settings.');
  }
  await refreshRecent();
};

export const removeRecent = (id: string): Promise<void> => removing([id], () => removeDocuments([id]));
export const removeAllRecent = (): Promise<void> => removing('all', removeEverything);

/** Whether documents are kept from now on, the open one among them. What is kept already stays until it is removed. */
export const keepDocuments = (isOn: boolean): void => {
  chooseKeeping(isOn);
  library.set({ isOn });
  if (isOn) keepOpen();
  tellTabs({});
};
