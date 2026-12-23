////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openSource, PasswordRequiredError, type SourceDoc } from '../../document';
import { breathe, exportStateOf } from '../../export';
import { commitSession, editor, type ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparePages, type ComparedPages, type Found } from './comparePages';
import { comparison, NOTHING_COMPARED } from './comparison';
import { readFilePage, readRedactedPage, readUnread, redactionsOn, withoutRedactions } from './readPages';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { Stopped } from '../infrastructure/inSlices';
import { openAsNow, untouched, type AsNow } from '../infrastructure/openAsNow';
////////////////////////////////////////////////////////////////////////////////////////??

const NOT_A_PDF = 'That file could not be read as a PDF. Choose another one.';
const NOT_READ = 'The two could not be compared. Try again, or choose another PDF.';

/** What is let go of when the view closes: the other file is kept nowhere else. */
let running: { stop: AbortController; closing: (() => Promise<unknown>)[] } | null = null;

/** Lets go of everything that a comparison held, also while it still runs. */
const letGo = (): void => {
  const last = running;
  running = null;
  last?.stop.abort(new Stopped());
  for (const close of last?.closing ?? []) void close().catch(() => {});
};

/** Shares of the whole that reading takes, and comparing the pictures. */
const READING = 0.3;

const run = async (other: SourceDoc): Promise<void> => {
  letGo();
  const own = { stop: new AbortController(), closing: [() => other.pdfjs.destroy()] };
  running = own;
  const { signal } = own.stop;
  comparison.set({ ...NOTHING_COMPARED, later: comparison.get().later, stage: 'working', doing: 'Writing the open PDF as it is now' });
  try {
    if (!untouched(exportStateOf())) await readUnread(signal);
    const state = exportStateOf();
    const redactions = state.pages.map(page => redactionsOn(state, page));
    const opened = async (as: ExportState): Promise<AsNow> => {
      const file = await openAsNow(as);
      // Whoever closed the view in the meantime let go of what there was, and this came after it.
      if (signal.aborted) await file.close();
      signal.throwIfAborted();
      own.closing.push(file.close);
      return file;
    };
    const now = await opened(state);
    const bare = redactions.some(({ length }) => length) ? await opened(withoutRedactions(state)) : null;
    comparison.set({ missing: now.missing });

    const [a, b]: [ComparedPages, ComparedPages] = [
      { doc: now.doc, pages: [] },
      { doc: other.pdfjs, pages: [] },
    ];
    const total = state.pages.length + other.pageCount;
    const read = async ({ doc, pages }: ComparedPages, count: number, readPage = readFilePage): Promise<void> => {
      for (let i = 0; i < count; i += 1) {
        pages.push(await readPage(doc, i));
        signal.throwIfAborted();
        comparison.set({ doing: 'Reading the pages', share: (READING * (a.pages.length + b.pages.length)) / total });
        await breathe();
        // While others had their turn somebody may have closed it, and then nothing more is written down.
        signal.throwIfAborted();
      }
    };
    await read(a, state.pages.length, (doc, i) => (bare && redactions[i].length ? readRedactedPage(doc, bare.doc, i, redactions[i]) : readFilePage(doc, i)));
    // It is the one thing here that has what was redacted.
    await bare?.close();
    await read(b, other.pageCount);

    const compared = ({ doc, pages }: ComparedPages, name: string) => ({ name, doc, sheets: pages.map(({ width, height }) => ({ width, height })) });
    const tell = ({ pairs, changes, notes, done }: Found): void =>
      comparison.set(({ current }) => ({
        pairs,
        changes,
        notes,
        // The picture may show that a change is none, or that it is a part of another.
        current: changes.some(({ id }) => id === current) ? current : null,
        doing: `Comparing how the pages look: ${done} of ${pairs.length}`,
        share: READING + ((1 - READING) * done) / Math.max(1, pairs.length),
      }));
    comparison.set({ a: compared(a, `${state.fileName}`), b: compared(b, other.name) });
    const found = await comparePages(a, b, tell, signal);
    signal.throwIfAborted();
    tell(found);
    comparison.set({ stage: 'done', doing: '', share: 1 });
  } catch (error) {
    // Somebody closed it, and what there is now is not this one's.
    if (signal.aborted) return;
    letGo();
    comparison.set({ ...NOTHING_COMPARED, later: comparison.get().later, stage: 'choosing', fault: NOT_READ });
    console.error(error);
  }
};

/** Which of the views it is, counted as they are opened. What was chosen in one is not for the next. */
let view = 0;
/** A question for a password goes with the view that it was asked in. */
let asked: object | null = null;

const forgetQuestion = (): void => {
  if (asked && editor.get().locked === asked) editor.set({ locked: null });
  asked = null;
};

/** Opens the view, which asks for the other file. What was still being typed is a part of the document. */
export const openComparison = (): void => {
  view += 1;
  commitSession();
  comparison.set({ ...NOTHING_COMPARED, stage: 'choosing' });
};

export const closeComparison = (): void => {
  view += 1;
  forgetQuestion();
  letGo();
  comparison.set(NOTHING_COMPARED);
};

/** Asks for another file to compare with, and forgets the last one. */
export const chooseAnother = (): void => {
  view += 1;
  forgetQuestion();
  letGo();
  comparison.set({ ...NOTHING_COMPARED, stage: 'choosing' });
};

/**
 * Compares the open document with this file. It is opened for that alone: it does not come into the document, nor into what
 * can be undone, nor among the files that are kept in the browser.
 */
export const compareWith = async (file: File, password?: string, own = view): Promise<void> => {
  if (own !== view || comparison.get().stage === 'closed') return;
  comparison.set({ fault: null });
  /** Whether the view was closed while the file was being opened, or another file was faster. Then nobody is asked for anything any more. */
  const isLate = (): boolean => {
    if (own !== view) return true;
    if (comparison.get().stage === 'choosing') return false;
    forgetQuestion();
    return true;
  };
  let opened: Awaited<ReturnType<typeof openSource>>;
  try {
    opened = await openSource(file, password);
  } catch (error) {
    if (isLate()) return;
    if (error instanceof PasswordRequiredError) {
      const question = { file, wrongPassword: error.wrongPassword, open: (given: string) => compareWith(file, given, own) };
      asked = question;
      editor.set({ locked: question });
    } else {
      forgetQuestion();
      comparison.set({ fault: NOT_A_PDF });
    }
    return;
  }
  if (isLate()) {
    await opened.source.pdfjs.destroy();
    return;
  }
  forgetQuestion();
  await run(opened.source);
};

/** Reads the two the other way round: what was put in was taken out. */
export const swapSides = (): void => comparison.set(({ later }) => ({ later: later === 'a' ? 'b' : 'a' }));
