////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { blocksByIdOf, linesByIdOf, openDocument } from '../../document';
import type { ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** The open document as it is now, for a file to be written from. */
export const exportStateOf = (): ExportState => {
  const { sources, pages, elements, pageText, formFields, formValues, decorations, parts, assets, fileName } = openDocument.get();
  return {
    sources,
    pages,
    elements,
    linesById: linesByIdOf(pageText),
    blocksById: blocksByIdOf(pageText),
    formFields,
    formValues,
    decorations,
    parts,
    assets,
    fileName,
  };
};
