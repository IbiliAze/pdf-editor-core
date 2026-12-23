////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { engineThatKnows, scanned, type Sheet } from '../../../test/scans';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { rotatePages } from '../../pages/application/pageActions';
import { editor } from '../../workspace';
import { redo, undo } from '../../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { canRecognise, withoutText } from './pages';
import { forgetRecognised, forgetRun, readWith, recognise, useRecognition } from './recognise';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { EngineNotStarted, type StartEngine } from '../domain/engine';
////////////////////////////////////////////////////////////////////////////////////////??

const SHEETS: Sheet[] = ['heron', 'grebe', 'egret'].map((bird, i) => ({ lines: [[`The ${bird} waits`, 40, 60 + i * 40]] }));
let bytes: Uint8Array;
beforeAll(async () => {
  bytes = await scanned(SHEETS);
});

let engines: ReturnType<typeof engineThatKnows>[];
let start: ReturnType<typeof vi.fn<StartEngine>>;
let notify: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  installEngine();
  editorWith();
  await openBytes(bytes);
  engines = [];
  start = vi.fn<StartEngine>(async () => {
    const engine = engineThatKnows(SHEETS);
    engines.push(engine);
    return engine;
  });
  readWith(start);
  notify = vi.fn();
  editor.set({ notify: notify as never });
});
afterEach(() => readWith());

const pages = () => openDocument.get().pages;
const ids = () => pages().map(({ id }) => id);
const says = () =>
  ids().map(id =>
    openDocument
      .get()
      .pageText[id].lines.map(({ text }) => text)
      .join('|'),
  );
const underway = () => useRecognition.getState().underway;
/** Lets the engine wait before it reads the page with this number, until it is told to go on. */
const holdAt = (nth: number): { isThere: Promise<void>; goOn: () => void } => {
  let goOn = (): void => undefined;
  let arrive = (): void => undefined;
  const held = new Promise<void>(resolve => (goOn = resolve));
  const isThere = new Promise<void>(resolve => (arrive = resolve));
  start.mockImplementation(async () => {
    const engine = engineThatKnows(SHEETS);
    engines.push(engine);
    const { read } = engine;
    engine.read = async (picture, { onProgress, signal }) => {
      if (engine.reads === nth - 1) {
        arrive();
        onProgress(0.5);
        await Promise.race([held, new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]);
      }
      return read(picture, { onProgress, signal });
    };
    return engine;
  });
  return { isThere, goOn: () => goOn() };
};

describe('recognising pages', () => {
  it('puts their words with the text of the document, and says how many', async () => {
    expect(withoutText(pages(), openDocument.get().pageText, openDocument.get().parts)).toHaveLength(3);
    await recognise(ids(), 'eng');
    expect(says()).toEqual(['The heron waits', 'The grebe waits', 'The egret waits']);
    expect(openDocument.get().pageText[ids()[0]].lines[0].recognised).toBe(true);
    expect(notify).toHaveBeenCalledWith('success', expect.stringMatching(/^Recognised 9 words on 3 pages\. Some may be wrong or missing/));
    expect(withoutText(pages(), openDocument.get().pageText, openDocument.get().parts)).toEqual([]);
  });

  it('is one step, which can be taken back and done again', async () => {
    await recognise(ids(), 'eng');
    undo();
    expect(says()).toEqual(['', '', '']);
    expect(openDocument.get().parts.recognised).toBeUndefined();
    redo();
    expect(says()).toEqual(['The heron waits', 'The grebe waits', 'The egret waits']);
  });

  it('reads one page of a file once, however often it is in the document, and no page that was added empty', async () => {
    const [first] = pages();
    openDocument.set({ pages: [first, { ...first, id: 'copy' }, ...blankPages(1)] });
    await openDocument.get().ensureAllPageText();
    await recognise(['copy', first.id, 'p1'], 'eng');
    expect(engines[0].reads).toBe(1);
    expect(says()).toEqual(['The heron waits', 'The heron waits', '']);
  });

  it('does nothing when no page can be read', async () => {
    await recognise([], 'eng');
    await recognise(['gone'], 'eng');
    expect(start).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('starts the engine once, in the language that was asked for, and gives its memory back', async () => {
    await recognise(ids(), 'pol');
    expect(start.mock.calls.map(([language]) => language)).toEqual(['pol']);
    expect(engines.map(({ reads, hasEnded }) => [reads, hasEnded])).toEqual([[3, true]]);
  });

  it('adds to what was recognised before', async () => {
    await recognise([ids()[0]], 'eng');
    await recognise([ids()[2]], 'eng');
    expect(says()).toEqual(['The heron waits', '', 'The egret waits']);
  });
});

describe('while pages are being read', () => {
  it('says which page it is, and how far', async () => {
    const { isThere, goOn } = holdAt(2);
    const [, second, third] = ids();
    const run = recognise([second, third], 'eng');
    expect(underway()).toMatchObject({ nth: 1, total: 2, done: 0 });
    expect(underway()?.page).toBeUndefined();
    expect(canRecognise()).toBe(false);
    await isThere;
    expect(underway()).toMatchObject({ page: 3, nth: 2, total: 2, done: 0.75 });
    // A second run is not begun beside it.
    await recognise(ids(), 'eng');
    expect(start).toHaveBeenCalledTimes(1);
    goOn();
    await run;
    expect(underway()).toBeNull();
    expect(canRecognise()).toBe(true);
  });

  it('stops at once, and keeps the pages that were finished', async () => {
    const { isThere } = holdAt(3);
    const run = recognise(ids(), 'eng');
    await isThere;
    // Nothing is put in the document before the end, so that all of it is one step.
    expect(openDocument.get().parts.recognised).toBeUndefined();
    underway()!.stop();
    expect(underway()).toBeNull();
    await run;
    expect(says()).toEqual(['The heron waits', 'The grebe waits', '']);
    expect(notify).toHaveBeenCalledWith('info', expect.stringMatching(/^Stopped\. Recognised 6 words on 2 pages/));
    expect(engines[0].hasEnded).toBe(true);
    undo();
    expect(says()).toEqual(['', '', '']);
  });

  it('forgets everything when the document is closed, and says nothing', async () => {
    const { isThere } = holdAt(2);
    const run = recognise(ids(), 'eng');
    await isThere;
    forgetRun();
    await run;
    expect(openDocument.get().parts.recognised).toBeUndefined();
    expect(notify).not.toHaveBeenCalled();
    expect(engines[0].hasEnded).toBe(true);
  });

  /** Lets the text of the page with this number wait, until it is told to go on. */
  const holdText = (nth: number): { isAsked: Promise<void>; goOn: () => void } => {
    const { ensurePageText } = openDocument.get();
    let goOn = (): void => undefined;
    let ask = (): void => undefined;
    const held = new Promise<void>(resolve => (goOn = resolve));
    const isAsked = new Promise<void>(resolve => (ask = resolve));
    const waited = ids()[nth - 1];
    openDocument.set({
      ensurePageText: async id => {
        if (id === waited) {
          ask();
          await held;
        }
        return ensurePageText(id);
      },
    });
    onTestFinished(() => openDocument.set({ ensurePageText }));
    return { isAsked, goOn: () => goOn() };
  };

  it('puts nothing into the next document when it was stopped, and the document replaced before it had ended', async () => {
    const { isAsked, goOn } = holdText(2);
    const run = recognise(ids(), 'eng');
    await isAsked;
    underway()!.stop();
    // What was finished is kept at once, in the document that it was read from.
    expect(says()).toEqual(['The heron waits', '', '']);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(engines[0].hasEnded).toBe(true);
    await openBytes(await scanned([{ lines: [['Another letter', 40, 60]] }]));
    goOn();
    await run;
    expect(openDocument.get().parts.recognised).toBeUndefined();
    expect(says()).toEqual(['']);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('gives back an engine that comes only after it was stopped', async () => {
    let come = (): void => undefined;
    const engine = engineThatKnows(SHEETS);
    start.mockImplementation(() => new Promise(resolve => (come = () => resolve(engine))));
    const run = recognise(ids(), 'eng');
    underway()!.stop();
    come();
    await run;
    expect([engine.reads, engine.hasEnded]).toEqual([0, true]);
    expect(openDocument.get().parts.recognised).toBeUndefined();
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('goes by the document, whatever became of the run', async () => {
    const { isThere, goOn } = holdAt(1);
    const run = recognise(ids(), 'eng');
    await isThere;
    openDocument.set({ documentId: 'another' });
    goOn();
    await run;
    expect(openDocument.get().parts.recognised).toBeUndefined();
    expect(notify).not.toHaveBeenCalled();
    expect(underway()).toBeNull();
  });

  it('begins anew at once, though the one before has not ended', async () => {
    const { isAsked, goOn } = holdText(2);
    const first = recognise(ids(), 'eng');
    await isAsked;
    underway()!.stop();
    expect(canRecognise()).toBe(true);
    const second = recognise([ids()[2], ids()[1]], 'eng');
    const { stop } = underway()!;
    expect(underway()).toMatchObject({ nth: 1, total: 2 });
    goOn();
    await first;
    // The first cleans up after itself, and not after the second.
    expect(underway()).toMatchObject({ total: 2 });
    await second;
    expect(underway()).toBeNull();
    expect(says()).toEqual(['The heron waits', 'The grebe waits', 'The egret waits']);
    expect(engines.map(({ hasEnded }) => hasEnded)).toEqual([true, true]);
    // The button of a run that is over does nothing any more.
    stop();
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('begins at once in the next document too', async () => {
    const { isAsked, goOn } = holdText(1);
    const first = recognise(ids(), 'eng');
    await isAsked;
    await openBytes(bytes);
    const second = recognise([ids()[2]], 'eng');
    expect(underway()).toMatchObject({ total: 1 });
    goOn();
    await Promise.all([first, second]);
    expect(says()).toEqual(['', '', 'The egret waits']);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('passes over a page that was deleted meanwhile', async () => {
    const { isThere, goOn } = holdAt(1);
    const all = ids();
    const run = recognise(all, 'eng');
    await isThere;
    openDocument.set({ pages: pages().filter(({ id }) => id !== all[1]) });
    goOn();
    await run;
    expect(says()).toEqual(['The heron waits', 'The egret waits']);
    expect(notify).toHaveBeenCalledWith('success', expect.stringContaining('on 2 pages'));
  });
});

describe('when something fails', () => {
  it('names the page, and reads the next one with a new engine', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    start.mockImplementation(async () => {
      const engine = engineThatKnows(SHEETS);
      if (engines.push(engine) === 1) engine.read = () => Promise.reject(new Error('out of memory'));
      return engine;
    });
    await recognise(ids(), 'eng');
    expect(says()).toEqual(['', 'The grebe waits', 'The egret waits']);
    expect(engines.map(({ hasEnded }) => hasEnded)).toEqual([true, true]);
    expect(notify).toHaveBeenCalledWith('error', expect.stringMatching(/on 2 pages.* Page 1 could not be read\. Try it again alone\.$/));
    expect(warned).toHaveBeenCalledOnce();
  });

  it('says why the engine did not start, or that it did not', async () => {
    start.mockRejectedValueOnce(new EngineNotStarted('Check your connection, then try again.'));
    await recognise(ids(), 'eng');
    expect(notify).toHaveBeenLastCalledWith('error', 'Check your connection, then try again.');
    start.mockRejectedValueOnce(new Error('x is undefined'));
    await recognise(ids(), 'eng');
    expect(notify).toHaveBeenLastCalledWith('error', 'The text could not be recognised. Reload the page, then try again.');
    expect(openDocument.get().parts.recognised).toBeUndefined();
    expect(underway()).toBeNull();
  });
});

describe('what was recognised', () => {
  it('can be taken out again, for some pages or for all, as one step', async () => {
    await recognise(ids(), 'eng');
    forgetRecognised([pages()[1]]);
    expect(says()).toEqual(['The heron waits', '', 'The egret waits']);
    forgetRecognised(pages());
    expect(says()).toEqual(['', '', '']);
    expect(openDocument.get().parts.recognised).toBeUndefined();
    undo();
    expect(says()).toEqual(['The heron waits', '', 'The egret waits']);
  });

  it('stays on its page when that is turned', async () => {
    await recognise(ids(), 'eng');
    const before = openDocument.get().pageText[ids()[0]].lines[0];
    rotatePages([ids()[0]], 90);
    await openDocument.get().ensureAllPageText();
    expect(openDocument.get().pageText[ids()[0]].lines[0]).toMatchObject({ text: 'The heron waits', angle: before.angle + 90 });
  });
});
