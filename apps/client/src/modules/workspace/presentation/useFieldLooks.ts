////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { looksOf, useDocument, type FieldLooks, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** How the fields of a page are to be drawn now. It is another object only when that is another way, so that a page is not drawn again for nothing. */
export const useFieldLooks = (page: Page, overlaid: boolean): FieldLooks => {
  // Once a page was turned, its fields lie over it only when it was read again.
  const looks = useDocument(s => JSON.stringify(looksOf(page, s, overlaid && Boolean(s.pageText[page.id]))));
  return useMemo(() => JSON.parse(looks) as FieldLooks, [looks]);
};
