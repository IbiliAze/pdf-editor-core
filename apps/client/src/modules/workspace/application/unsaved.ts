////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { isSameSnapshot, openDocument, type Snapshot } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { registry } from './registry';
import { isSameTyped, typedNow, type Typed } from './typing';
////////////////////////////////////////////////////////////////////////////////////////??

let saved: Snapshot | null = null;
let kept: Snapshot | null = null;
let keptTyped: Typed | null = null;

/** The document as it is now, or as it was when it was written, is in a file: it was opened from one, or downloaded whole. */
export const markSaved = (inFile: Snapshot = openDocument.get().snapshot()): void => {
  saved = inFile;
  for (const hear of listeners) hear();
};

const listeners = new Set<() => void>();

/** Is told each time the document, or what was open of it, has been put into a file. */
export const onSaved = (hear: () => void): (() => void) => {
  listeners.add(hear);
  return () => void listeners.delete(hear);
};

/** The document as it was then is kept in this browser, with what was being typed beside its pages, and can be opened again as it was. Null when it is kept no more. */
export const markKept = (inBrowser: Snapshot | null, typed: Typed | null = null): void => {
  kept = inBrowser;
  keptTyped = typed;
};

/** Whether the document as it was then is in a file. */
export const isInFile = (snapshot: Snapshot): boolean => saved !== null && isSameSnapshot(saved, snapshot);

/** What would be lost with the tab: it is neither in a file nor kept in this browser. */
export interface Unsaved {
  /** The document was changed. */
  hasChanges: boolean;
  /** What is being typed beside the pages, in words. It is in no file, whatever became of the document. */
  typed: readonly string[];
}

export const NOTHING_UNSAVED: Unsaved = { hasChanges: false, typed: [] };

export const unsavedNow = (): Unsaved => {
  const { pages, snapshot } = openDocument.get();
  if (!pages.length) return NOTHING_UNSAVED;
  const now = snapshot();
  const typed = typedNow();
  return {
    hasChanges: !isInFile(now) && !(kept && isSameSnapshot(kept, now)),
    typed: typed && !isSameTyped(typed, keptTyped) ? registry().typing.flatMap(({ name, called }) => (name in typed ? [called] : [])) : [],
  };
};

export const hasUnsavedWork = (): boolean => {
  const { hasChanges, typed } = unsavedNow();
  return hasChanges || typed.length > 0;
};
