////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document';
import { NothingToWrite } from '../../export';
import type { ExportOptions, ExportState, WrittenFile } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPages } from './readPages';
import { pageNumbers } from './writePictures';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { csv, tablesOf } from '../domain/csv';
import { layOut } from '../domain/layout';
import { numbered } from '../domain/names';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { Archive } from '../infrastructure/archive';
////////////////////////////////////////////////////////////////////////////////////////??

const NONE = 'No table was found in these pages, so there is nothing to download. A table is known by the lines around it, or by columns that stand in line.';

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** Whether these are two pages of one file. Two reports may say the same around their tables, and so does a page that is there twice. */
const isOfOne = ({ source: a }: Page, { source: b }: Page): boolean =>
  a.kind === 'pdf' && b.kind === 'pdf' && a.docId === b.docId && a.pageIndex !== b.pageIndex;

/** Every table for a spreadsheet: one by itself, or several in a zip. */
export const writeTables = async (state: ExportState, options: ExportOptions): Promise<WrittenFile> => {
  const numbers = pageNumbers(state, options.pageIds);
  const tables = tablesOf(layOut(await readPages(state, options)).pages, page => !isOfOne(state.pages[numbers[page - 1] - 1], state.pages[numbers[page] - 1]));
  if (!tables.length) throw new NothingToWrite(NONE);

  const on = [...new Set(tables.flatMap(({ pages }) => pages.map(page => String(numbers[page]))))];
  const where = `page${on.length === 1 ? '' : 's'} ${list.format(on)}`;
  options.tell?.(tables.length === 1 ? `One table was found, on ${where}.` : `${tables.length} tables were found, on ${where}.`);

  const files = tables.map(({ cells }) => new TextEncoder().encode(csv(cells)));
  if (files.length === 1) return { bytes: files[0] };
  const archive = new Archive();
  for (const [i, bytes] of files.entries()) archive.add(numbered(`${options.fileName || state.fileName} table`, i + 1, files.length, 'csv'), bytes);
  return { bytes: archive.finish(), extension: 'zip', mime: 'application/zip' };
};
