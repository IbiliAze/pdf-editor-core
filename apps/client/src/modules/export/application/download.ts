////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { commitTyped, editor, kindOf, markSaved, registry, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exportStateOf } from './exportState';
import { chooseStrategy } from './strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { saveFile } from '../infrastructure/saveFile';
////////////////////////////////////////////////////////////////////////////////////////??

export interface DownloadRequest extends ExportOptions {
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

/** A download that takes long enough for somebody to wonder. */
export interface Underway {
  message: string;
  /** From 0 to 1. */
  done: number;
  /** Ends it, without a file, before its next step. */
  stop: () => void;
}

/** What somebody said already of the file they want, before the dialog asks. */
export interface DownloadStart {
  exporter?: string;
  options?: ExportOptions;
}

export interface Downloads {
  /** When the last download finished. */
  lastDownloadAt: number | null;
  /** Whether the dialog that asks how is open. */
  dialogOpen: boolean;
  /** What that dialog begins with. */
  startWith: DownloadStart;
  underway: Underway | null;
}

export const useDownloads = create<Downloads>()(() => ({ lastDownloadAt: null, dialogOpen: false, startWith: {}, underway: null }));

/** Opens the dialog that asks how, when there is something to download. */
export const askHow = (startWith: DownloadStart = {}): void => {
  if (openDocument.get().pages.length) useDownloads.setState({ dialogOpen: true, startWith });
};

/** There is nothing of the kind that was asked for in these pages, and why. It is said as it is: nothing went wrong. */
export class NothingToWrite extends Error {}

/** Somebody changed their mind. */
class Stopped extends Error {}

/** What is quicker than this has no use for a bar. */
const LONG_MS = 800;

/**
 * The pages that have to be read before they can be written. A new file is made from what was read off all of them. In the
 * original file, changed text is written over the line it stood in, an answer goes into a field that was found on a page,
 * and a new field may be named by words that have to be seen still. A file of words is made from nothing else.
 */
const unreadPages = (pageIds: string[], readsPages: boolean): string[] => {
  const { pages, elements, formValues, pageText } = openDocument.get();
  if (readsPages) return pageIds.filter(id => !pageText[id]);
  const needsAll = chooseStrategy(exportStateOf(), pageIds) === 'rebuild' || Object.keys(formValues).length > 0;
  const needed = new Set(
    elements.flatMap(el => {
      const kind = kindOf(el);
      return [...(kind?.pageText ? [el.pageId] : []), ...(kind?.hasWordsFrom?.(el) ?? [])];
    }),
  );
  return pages.map(({ id }) => id).filter(id => !pageText[id] && (needsAll || needed.has(id)));
};

const write = async ({ exporter: wanted, ...options }: DownloadRequest): Promise<DownloadedFile> => {
  const { exporters } = registry();
  const exporter = exporters.find(({ id }) => id === wanted) ?? exporters[0];
  // What is still being typed belongs in the file.
  commitTyped();
  const pageIds = options.pageIds?.length ? options.pageIds : openDocument.get().pages.map(page => page.id);
  // A page that never came into view has not been read, nor has one that was turned since.
  const { readsPages = false } = exporter;
  for (let unread = unreadPages(pageIds, readsPages); unread.length; unread = unreadPages(pageIds, readsPages)) {
    for (const [i, pageId] of unread.entries()) {
      options.onProgress?.('Reading pages…', i / unread.length / 2);
      await openDocument.get().ensurePageText(pageId);
    }
  }
  const state = exportStateOf();
  const written = openDocument.get().snapshot();
  const fileName = options.fileName || state.fileName || 'document';
  const { bytes, extension = exporter.extension, mime = exporter.mime } = await exporter.write(state, { ...options, fileName });
  const name = `${fileName}.${extension}`;
  saveFile(bytes, name, mime);
  const isForOneUse = registry().downloadFields.some(field => field.isForOneUse?.(options));
  if (exporter.whole && !options.pageIds?.length && !isForOneUse) markSaved(written);
  return { fileName: name, pageCount: pageIds.length, byteSize: bytes instanceof Blob ? bytes.size : bytes.byteLength };
};

/** Says how far the files are once it takes long, and lets go of them when they are no longer wanted. */
const watched = (onLong: () => void): { onProgress: (message: string, done: number) => void; end: () => void } => {
  let isStopped = false;
  let isLong = false;
  let latest: Underway = {
    message: '',
    done: 0,
    stop: () => {
      isStopped = true;
    },
  };
  const show = (): void => {
    if (isLong) useDownloads.setState({ underway: latest });
  };
  const timer = setTimeout(() => {
    isLong = true;
    onLong();
    show();
  }, LONG_MS);
  return {
    onProgress: (message, done) => {
      if (isStopped) throw new Stopped();
      latest = { ...latest, message, done };
      show();
    },
    end: () => {
      clearTimeout(timer);
      useDownloads.setState({ underway: null });
    },
  };
};

const writeAll = async (requests: readonly DownloadRequest[]): Promise<DownloadedFile[]> => {
  const { notify } = editor.get();
  notify('info', 'Preparing your download…');
  const { notice: preparing } = editor.get();
  // From then on the bar says the same, and more.
  const { onProgress, end } = watched(() => editor.set(s => (s.notice === preparing ? { notice: null } : {})));
  /** What several files, or several pages of one, have to say is said once. */
  const notes = new Set<string>();
  let isWarned = false;
  const tell = (note: string, isWarning = false): void => {
    notes.add(note);
    isWarned ||= isWarning;
  };
  try {
    const files: DownloadedFile[] = [];
    for (const [i, request] of requests.entries()) {
      const ofAll = (message: string, done: number): void => onProgress(message, (i + done) / requests.length);
      files.push(await write({ ...request, onProgress: ofAll, tell }));
    }
    const done = files.length === 1 ? `Downloaded ${files[0].fileName}.` : `Downloaded ${files.length} files.`;
    notify(isWarned ? 'error' : 'success', [done, ...notes].join(' '));
    useDownloads.setState({ lastDownloadAt: Date.now() });
    return files;
  } catch (error) {
    if (error instanceof Stopped) notify('info', 'The download was stopped.');
    else if (error instanceof NothingToWrite) notify('info', error.message);
    else notify('error', `Export failed: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  } finally {
    end();
  }
};

/** Downloads one file for each request, once the gate lets it. */
export const download = (requests: readonly DownloadRequest[]): Promise<void> => gate(() => writeAll(requests));
