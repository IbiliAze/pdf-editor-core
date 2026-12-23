//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Page } from './page';
import type { DocumentParts } from './parts';
////////////////////////////////////////////////////////////////////////////////////////??

declare module './parts' {
  interface DocumentParts {
    /** Comments of a file that were taken out here, with their answers: by `filePageOf` their page, and then by the id that pdf.js gives them. */
    removedComments?: Readonly<Record<string, readonly string[]>>;
  }
}

const NONE: readonly string[] = [];

/** Which page of which file a page is. A page that is there twice is the same one both times, so what is taken out of it is gone from both. */
export const filePageOf = ({ source }: Pick<Page, 'source'>): string => (source.kind === 'pdf' ? `${source.docId}/${source.pageIndex}` : '');

/** The comments that were taken out of the page of a file. */
export const removedCommentsOn = (page: Pick<Page, 'source'>, { removedComments }: DocumentParts): readonly string[] =>
  removedComments?.[filePageOf(page)] ?? NONE;
