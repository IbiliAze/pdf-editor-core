const PREFIX = 'em-pdf-document-';

type Release = () => void;

const nobodyIsInTheWay: Release = () => undefined;

/**
 * Holds a document for this tab for as long as it is open here: two that wrote to one record would take each other's work
 * away. The browser lets go of it with the tab, however that ends. Null when another tab has it. A browser without locks
 * says nothing about other tabs, and then the document just opens.
 */
export const holdDocument = (id: string): Promise<Release | null> =>
  new Promise(resolve => {
    if (!navigator.locks) {
      resolve(nobodyIsInTheWay);
      return;
    }
    navigator.locks
      .request(`${PREFIX}${id}`, { ifAvailable: true }, lock => {
        if (lock) return new Promise<void>(release => resolve(release));
        resolve(null);
        return undefined;
      })
      .catch(() => resolve(nobodyIsInTheWay));
  });

/** The documents that are open now, in this tab or another. */
export const openDocuments = async (): Promise<Set<string>> => {
  try {
    const { held = [] } = (await navigator.locks?.query()) ?? {};
    return new Set(held.flatMap(({ name }) => (name?.startsWith(PREFIX) ? [name.slice(PREFIX.length)] : [])));
  } catch {
    return new Set();
  }
};
