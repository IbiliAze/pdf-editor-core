////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPage } from './readPage';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { EngineNotStarted, type Engine, type StartEngine } from '../domain/engine';
import type { Language } from '../domain/languages';
import { aboutRun } from '../domain/words';
import { sourcePageOf, type RecognisedPage } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { startEngine } from '../infrastructure/engine';
////////////////////////////////////////////////////////////////////////////////////////??

/** Pages that are being read. */
export interface Underway {
  /** The number of the page, and nothing while the engine is still on its way. */
  page?: number;
  /** Which of how many it is. */
  nth: number;
  total: number;
  /** From 0 to 1. */
  done: number;
  /** Ends it at once, and keeps the pages that were finished. */
  stop: () => void;
}

interface Recognition {
  /** The page that somebody was looking at when they asked for it, while they are asked which pages they mean. */
  asking: { pageId: string } | null;
  /** As it was chosen last. */
  language: Language;
  underway: Underway | null;
}

export const useRecognition = create<Recognition>()(() => ({ asking: null, language: 'eng', underway: null }));

/** The one that goes on. One that was ended may still wait for something, and has no say any more. */
let run: AbortController | null = null;

/** The document is gone, and what was read of it with it. */
export const forgetRun = (): void => {
  run?.abort();
  useRecognition.setState({ asking: null });
};

let start: StartEngine = startEngine;
/** For a test, which has neither a worker nor the engine's files. */
export const readWith = (other: StartEngine = startEngine): void => {
  start = other;
};

/** Each page of a file once, however often it is in the document. */
const toRead = (pageIds: readonly string[]): string[] => {
  const seen = new Set<string>();
  return openDocument.get().pages.flatMap(page => {
    const source = sourcePageOf(page);
    if (!source || !pageIds.includes(page.id) || seen.has(source)) return [];
    seen.add(source);
    return [page.id];
  });
};

const pageNow = (id: string): { page: Page; number: number } | undefined => {
  const { pages } = openDocument.get();
  const index = pages.findIndex(page => page.id === id);
  return index < 0 ? undefined : { page: pages[index], number: index + 1 };
};

/** Keeps what was read with the document, all of it as one step. */
const keep = (read: Readonly<Record<string, RecognisedPage>>): void => {
  const { parts, setParts } = openDocument.get();
  if (Object.keys(read).length) setParts({ recognised: { ...parts.recognised, ...read } });
};

/** Reads the words in the pictures on these pages, one page after the other, and keeps them with the document. */
export const recognise = async (pageIds: readonly string[], language: Language): Promise<void> => {
  const ids = toRead(pageIds);
  if (run || !ids.length) return;
  const { documentId } = openDocument.get();
  const own = new AbortController();
  run = own;
  const { signal } = own;

  const read: Record<string, RecognisedPage> = {};
  const failed: number[] = [];
  let engine: Engine | null = null;
  let notStarted: string | undefined;

  /** Makes room for the next run, unless that has begun. */
  const leave = (): void => {
    if (run !== own) return;
    run = null;
    useRecognition.setState({ underway: null });
  };
  const finish = (isStopped: boolean): void => {
    // By the document itself: it may be another one by now, whatever was heard of that here.
    if (openDocument.get().documentId !== documentId) return;
    keep(read);
    const { type, message } = aboutRun({ read: Object.values(read), failed, notStarted, isStopped });
    editor.get().notify(type, message);
  };
  // All of it at once, and not when what is waited for ends: the card goes at the press of its button, and what was finished
  // is kept while the document is still the one that it was read from.
  const stop = (): void => {
    if (run !== own) return;
    own.abort();
    finish(true);
  };
  signal.addEventListener('abort', () => {
    engine?.end();
    leave();
  });
  const show = (now: Omit<Underway, 'total' | 'stop'>): void => {
    if (!signal.aborted) useRecognition.setState({ underway: { ...now, total: ids.length, stop } });
  };

  try {
    for (const [i, id] of ids.entries()) {
      show({ nth: i + 1, done: i / ids.length });
      engine ??= await start(language, signal);
      signal.throwIfAborted();
      // The page's own text is not recognised a second time.
      await openDocument.get().ensurePageText(id);
      signal.throwIfAborted();
      const now = pageNow(id);
      if (!now) continue;
      const { page, number } = now;
      show({ page: number, nth: i + 1, done: i / ids.length });
      const { sources, pageText } = openDocument.get();
      const text = (pageText[id]?.lines ?? []).filter(line => !line.recognised);
      try {
        const source = page.source.kind === 'pdf' ? sources[page.source.docId] : undefined;
        if (!source) continue;
        read[sourcePageOf(page)!] = await readPage(engine, source, page, text, {
          onProgress: done => show({ page: number, nth: i + 1, done: (i + done) / ids.length }),
          signal,
        });
      } catch (error) {
        signal.throwIfAborted();
        // The engine may have broken with this page, or run out of memory. The next page gets a new one.
        console.warn(`Could not read page ${number}`, error);
        failed.push(number);
        engine.end();
        engine = null;
      }
    }
  } catch (error) {
    if (!signal.aborted) notStarted = error instanceof EngineNotStarted ? error.message : 'The text could not be recognised. Reload the page, then try again.';
  } finally {
    engine?.end();
    leave();
  }
  if (!signal.aborted) finish(false);
};

/** Takes what was recognised on these pages out of the document again. */
export const forgetRecognised = (pages: readonly Page[]): void => {
  const { parts, setParts } = openDocument.get();
  const gone = new Set(pages.map(sourcePageOf));
  const left = Object.entries(parts.recognised ?? {}).filter(([source]) => !gone.has(source));
  setParts({ recognised: left.length ? Object.fromEntries(left) : undefined });
};
