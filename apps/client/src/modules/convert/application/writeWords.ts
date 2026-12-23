////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions, ExportState, WrittenFile } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPages } from './readPages';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Block, Usual } from '../domain/blocks';
import { layOut } from '../domain/layout';
import { markdown, plainText } from '../domain/write';
////////////////////////////////////////////////////////////////////////////////////////??

const writeWords =
  (write: (pages: readonly Block[][], usual: Usual) => string) =>
  async (state: ExportState, options: ExportOptions): Promise<WrittenFile> => {
    const { pages, usual } = layOut(await readPages(state, options));
    return { bytes: new TextEncoder().encode(write(pages, usual)) };
  };

/** What the pages say and nothing else, a paragraph to a row. */
export const writePlainText = writeWords(plainText);
/** The same with its headings, lists and tables marked. */
export const writeMarkdown = writeWords(markdown);
