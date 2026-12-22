////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { isSameSnapshot, openDocument, type Snapshot } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

let saved: Snapshot | null = null;

/** The document as it is now, or as it was when it was written, is in a file: it was opened from one, or downloaded whole. */
export const markSaved = (inFile: Snapshot = openDocument.get().snapshot()): void => {
  saved = inFile;
};

/** Whether closing the tab would lose work. */
export const hasUnsavedWork = (): boolean => {
  const { pages, snapshot } = openDocument.get();
  return pages.length > 0 && !(saved && isSameSnapshot(saved, snapshot()));
};
