////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { commitSession, editor, markSaved, registry, type ExportOptions } from '../../workspace';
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

const write = async ({ fileName, exporter: wanted, ...options }: DownloadRequest): Promise<DownloadedFile> => {
  const { exporters } = registry();
  const exporter = exporters.find(({ id }) => id === wanted) ?? exporters[0];
  // What is still being typed belongs in the file.
  commitSession();
  const pageIds = options.pageIds?.length ? options.pageIds : openDocument.get().pages.map(page => page.id);
  // A new file is written from what was read off its pages, and one that never came into view has not been read.
  if (chooseStrategy(exportStateOf(), pageIds) === 'rebuild') await openDocument.get().ensureAllPageText();
  const state = exportStateOf();
  const bytes = await exporter.write(state, options);
  const name = `${fileName || state.fileName || 'document'}.${exporter.extension}`;
  saveFile(bytes, name, exporter.mime);
  if (!options.pageIds?.length) markSaved();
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
