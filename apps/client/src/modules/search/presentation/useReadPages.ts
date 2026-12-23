////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** Reads every page, not just the ones that were scrolled to, and says how far it is: from 0 to 1, or null when all of them were read. */
export const useReadPages = (): number | null => {
  const pages = useDocument(s => s.pages);
  const pageText = useDocument(s => s.pageText);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!pages.length) return;
    const isUnread = pages.some(({ id }) => !pageText[id]);
    setScanning(isUnread);
    if (!isUnread) return;
    // Once the pages are others, what was begun for the ones before says nothing of these.
    let isLatest = true;
    void openDocument
      .get()
      .ensureAllPageText((done, total) => {
        if (isLatest) setProgress(done / total);
      })
      .finally(() => {
        if (isLatest) setScanning(false);
      });
    return () => {
      isLatest = false;
    };
    // Only when it opens or the pages change: what is read on the way must not start it again.
  }, [pages]);

  return scanning ? progress : null;
};
