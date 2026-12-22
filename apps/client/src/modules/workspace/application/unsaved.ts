////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { isSameSnapshot, openDocument, type Snapshot } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

let saved: Snapshot | null = null;

/** What is open now is in a file: it has just been opened, or downloaded whole. */
export const markSaved = (): void => {
  saved = openDocument.get().snapshot();
};

/** Whether closing the tab would lose work. */
export const hasUnsavedWork = (): boolean => {
  const { pages, snapshot } = openDocument.get();
  return pages.length > 0 && !(saved && isSameSnapshot(saved, snapshot()));
};
