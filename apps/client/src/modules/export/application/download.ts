////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { commitSession, editor, kindOf, markSaved, registry, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exportStateOf } from './exportState';
import { chooseStrategy } from './strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { saveFile } from '../infrastructure/saveFile';
////////////////////////////////////////////////////////////////////////////////////////??

export interface DownloadRequest extends ExportOptions {
  /** Without an extension. The document's own name when it is not given. */
  fileName?: string;
  /** Which kind of file. The first there is, a PDF, when it is not given. */
  exporter?: string;
}

/** What is known of a file that was downloaded. */
export interface DownloadedFile {
  fileName: string;
  pageCount: number;
  byteSize: number;
}

/** Decides when a download may go ahead, and hears what came of it. Without one, every download does at once. */
export type DownloadGate = (run: () => Promise<DownloadedFile[]>) => Promise<void>;

const open: DownloadGate = async run => {
  await run();
};
let gate = open;

export const setDownloadGate = (next: DownloadGate): (() => void) => {
  gate = next;
  return () => {
    gate = open;
  };
};

/** When the last download finished, and whether the dialog that asks how is open. */
export const useDownloads = create<{ lastDownloadAt: number | null; dialogOpen: boolean }>()(() => ({ lastDownloadAt: null, dialogOpen: false }));

/**
 * The pages that have to be read before they can be written. A new file is made from what was read off all of them. In the
 * original file, changed text is written over the line it stood in, and a radio button is known by its place among the
 * others of the document.
 */
const unreadPages = (pageIds: string[]): string[] => {
  const { pages, elements, formValues, pageText } = openDocument.get();
  const needsAll = chooseStrategy(exportStateOf(), pageIds) === 'rebuild' || Object.keys(formValues).length > 0;
  const rewritten = new Set(elements.filter(el => kindOf(el)?.pageText).map(el => el.pageId));
  return pages.map(({ id }) => id).filter(id => !pageText[id] && (needsAll || rewritten.has(id)));
};

const write = async ({ fileName, exporter: wanted, ...options }: DownloadRequest): Promise<DownloadedFile> => {
  const { exporters } = registry();
  const exporter = exporters.find(({ id }) => id === wanted) ?? exporters[0];
  // What is still being typed belongs in the file.
  commitSession();
  const pageIds = options.pageIds?.length ? options.pageIds : openDocument.get().pages.map(page => page.id);
  // A page that never came into view has not been read, nor has one that was turned since.
  for (let unread = unreadPages(pageIds); unread.length; unread = unreadPages(pageIds)) {
    for (const pageId of unread) await openDocument.get().ensurePageText(pageId);
  }
  const state = exportStateOf();
  const written = openDocument.get().snapshot();
  const bytes = await exporter.write(state, options);
  const name = `${fileName || state.fileName || 'document'}.${exporter.extension}`;
  saveFile(bytes, name, exporter.mime);
  if (!options.pageIds?.length) markSaved(written);
  return { fileName: name, pageCount: pageIds.length, byteSize: bytes.byteLength };
};

const writeAll = async (requests: readonly DownloadRequest[]): Promise<DownloadedFile[]> => {
  const { notify } = editor.get();
  notify('info', 'Preparing PDF…');
  try {
    const files: DownloadedFile[] = [];
    for (const request of requests) files.push(await write(request));
    notify('success', files.length === 1 ? `Downloaded ${files[0].fileName}.` : `Downloaded ${files.length} files.`);
    useDownloads.setState({ lastDownloadAt: Date.now() });
    return files;
  } catch (error) {
    notify('error', `Export failed: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
};

/** Downloads one file for each request, once the gate lets it. */
export const download = (requests: readonly DownloadRequest[]): Promise<void> => gate(() => writeAll(requests));
