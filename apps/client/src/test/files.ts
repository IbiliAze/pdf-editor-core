////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * PDFs as other programs write them, each with a page that was made up for it and the editor's own fonts:
 *
 * - `table-chrome`: a list, a table with lines around its cells and one without, printed by Chrome
 * - `table-typst`: the same two kinds of table, by Typst
 * - `table-quartz`: an invoice without lines, by macOS
 * - `letter-chrome`: a letter whose text is in two columns, with two addresses side by side at its head. It has no table
 */
export type MadeElsewhere = 'table-chrome' | 'table-typst' | 'table-quartz' | 'letter-chrome';

export const madeElsewhere = async (name: MadeElsewhere): Promise<Uint8Array> => Uint8Array.from(await readFile(resolve(__dirname, 'files', `${name}.pdf`)));
