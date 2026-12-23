////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commitSession } from './elements';
import { hasUnsavedWork, NOTHING_UNSAVED, unsavedNow, type Unsaved } from './unsaved';
////////////////////////////////////////////////////////////////////////////////////////??

/** What waits for an answer: another document would take the place of work that is nowhere else. */
export const useReplacing = create<{ go: (() => void) | null; lost: Unsaved }>()(() => ({ go: null, lost: NOTHING_UNSAVED }));

/** Keeps what is there now, if it can be kept somewhere that is not a file. */
type Keeper = () => Promise<void>;

const noKeeper: Keeper = async () => undefined;
let keepNow = noKeeper;

export const setKeeper = (next: Keeper): (() => void) => {
  keepNow = next;
  return () => {
    keepNow = noKeeper;
  };
};

/**
 * Lets another document take the place of the open one: at once when nothing is lost by it, and otherwise once somebody has
 * said that it may. Every way to open one goes through here, whether it comes from a file or from this browser.
 */
export const beforeReplacing = async (go: () => void): Promise<void> => {
  // What is still being typed on a page is in the document only once it is committed. What is typed beside the pages is kept as it is.
  commitSession();
  if (hasUnsavedWork()) await keepNow();
  if (hasUnsavedWork()) useReplacing.setState({ go, lost: unsavedNow() });
  else go();
};
