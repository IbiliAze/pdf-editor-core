////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document';
import { registry, type ExportState, type ExportStrategy } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Which of these pages have to leave as a picture. */
export const picturedPages = (state: Pick<ExportState, 'elements'>, pageIds: readonly string[]): string[] => registry().picturer?.pages(state, pageIds) ?? [];

/** Whether some page of a source is not in the file as itself. */
export const leavesPagesOut = (state: Pick<ExportState, 'sources'>, docId: string, pages: readonly Page[]): boolean => {
  const shown = new Set(pages.flatMap(({ source }) => (source.kind === 'pdf' && source.docId === docId ? [source.pageIndex] : [])));
  return shown.size < state.sources[docId].pageCount;
};

/**
 * The original file is kept, and with it its form, bookmarks and properties, only while every page still comes from it,
 * none is left out and none has to be a picture: pdf-lib writes every object it has loaded, also of a page that was
 * taken out.
 */
export const chooseStrategy = (state: Pick<ExportState, 'sources' | 'pages' | 'elements'>, pageIds: readonly string[]): ExportStrategy => {
  const pages = state.pages.filter(page => pageIds.includes(page.id));
  const docIds = new Set(pages.map(({ source }) => (source.kind === 'pdf' ? source.docId : null)));
  const [docId] = docIds;
  if (docIds.size !== 1 || docId === null || docId === undefined) return 'rebuild';
  return leavesPagesOut(state, docId, pages) || picturedPages(state, pageIds).length ? 'rebuild' : 'inplace';
};
