////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { breathe, NothingToWrite } from '../../export';
import type { Line } from '../../document';
import type { ExportOptions, ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPage } from './readPage';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { byAngle, type PageWritten } from '../domain/layout';
import { NO_RULES } from '../domain/rules';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readRules } from '../infrastructure/readRules';
////////////////////////////////////////////////////////////////////////////////////////??

const NO_WORDS =
  'There are no words in these pages that the editor can read, so there is nothing to put in the file. If this is a scan, use Recognise text first.';
const LEFT_OUT = 'Text that you added or changed and that lies partly under a redaction was left out whole.';

/** What is written on the pages that were asked for, a page at a time. */
export const readPages = async (state: ExportState, { pageIds, onProgress, tell }: ExportOptions): Promise<PageWritten[]> => {
  const pages = (pageIds?.length ? pageIds : state.pages.map(({ id }) => id)).flatMap(id => state.pages.find(page => page.id === id) ?? []);
  const lines = new Map<string, Line[]>();
  for (const line of Object.values(state.linesById)) lines.set(line.pageId, [...(lines.get(line.pageId) ?? []), line]);

  const read: PageWritten[] = [];
  let isLeftOut = false;
  for (const [i, page] of pages.entries()) {
    onProgress?.(`Reading page ${i + 1} of ${pages.length}…`, i / pages.length);
    const { pieces, leftOut } = readPage(state, page, lines.get(page.id) ?? [], i, pages.length);
    isLeftOut ||= leftOut;
    const [main = []] = byAngle(pieces);
    const rules = main.length ? await readRules(page, state.sources, main[0].angle) : NO_RULES;
    read.push({ pieces, rules });
    await breathe();
  }
  if (read.every(({ pieces }) => !pieces.length)) throw new NothingToWrite(NO_WORDS);
  if (isLeftOut) tell?.(LEFT_OUT);
  return read;
};
