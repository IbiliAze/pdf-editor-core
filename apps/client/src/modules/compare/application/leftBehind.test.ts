////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from '@cantoo/pdf-lib';
import { rgb, type PDFPage } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { added, LEASE, pdf, rows } from '../../../test/comparedFiles';
import { freshEditor } from '../../../test/editor';
import { fileOf, installEngine, openBytes } from '../../../test/engine';
import { installIndexedDb, libraryKeys } from '../../../test/indexedDb';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type PDFDocumentProxy, type PDFPageProxy } from '../../document';
import { editor, hasUnsavedWork } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { chooseAnother, closeComparison, compareWith, openComparison, swapSides } from './compare';
import { comparison, NOTHING_COMPARED, useComparison } from './comparison';
import { goTo, stepBy } from './goTo';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asText, inWords } from '../domain/inWords';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { compare } from '../index';
////////////////////////////////////////////////////////////////////////////////////////??

/** Hears of every document that the engine is asked to open. */
const openings = vi.hoisted(() => ({ heard: null as ((opened: Promise<PDFDocumentProxy>) => void) | null }));
vi.mock('pdfjs-dist', async original => {
  const engine = await original<typeof import('pdfjs-dist')>();
  const getDocument: typeof engine.getDocument = given => {
    const task = engine.getDocument(given);
    openings.heard?.(task.promise);
    return task;
  };
  return { ...engine, getDocument };
});

const lease = () => pdf([rows(LEASE)]);
const other = () => pdf([rows(LEASE.map(line => line.replace('30', '60').replace('alone', 'and nobody else')))]);
const locked = async (): Promise<File> => {
  const doc = await PDFDocument.load(await other());
  doc.encrypt({ userPassword: 'open sesame', ownerPassword: 'owner' });
  return fileOf(await doc.save(), 'locked.pdf');
};
const own = (): PDFDocumentProxy => Object.values(openDocument.get().sources)[0].pdfjs;
/** Every document of the engine that is let go of from here on. */
const letGo = (): PDFDocumentProxy[] => vi.spyOn(Object.getPrototypeOf(own()) as PDFDocumentProxy, 'destroy').mock.contexts as PDFDocumentProxy[];

beforeEach(async () => {
  installEngine();
  installIndexedDb();
  freshEditor();
  await openBytes(await lease());
});

describe('the other file', () => {
  it('comes into nothing that is kept: not the document, not what can be undone, not the files in this browser', async () => {
    const [before, keys, wasUnsaved] = [openDocument.get(), await libraryKeys(), hasUnsavedWork()];
    openComparison();
    await compareWith(fileOf(await other(), 'other.pdf'));
    expect(comparison.get()).toMatchObject({ stage: 'done', b: { name: 'other' } });
    expect(comparison.get().changes).toHaveLength(2);
    const after = openDocument.get();
    expect([after.sources, after.pages, after.elements, after.fileName]).toEqual([before.sources, before.pages, before.elements, before.fileName]);
    expect(hasUnsavedWork()).toBe(wasUnsaved);
    expect(after.undo()).toBe(false);
    expect(await libraryKeys()).toEqual(keys);
    closeComparison();
    expect(comparison.get()).toEqual(NOTHING_COMPARED);
  });

  it('is let go of when the view closes, with what was written for it, and the open document goes on', async () => {
    const gone = letGo();
    openComparison();
    await compareWith(fileOf(await other()));
    const [a, b] = [comparison.get().a?.doc, comparison.get().b?.doc];
    // Nothing was changed, so the open document is read as it is.
    expect(a).toBe(own());
    chooseAnother();
    expect(gone).toEqual([b]);
    expect(comparison.get()).toEqual({ ...NOTHING_COMPARED, stage: 'choosing' });

    added({ type: 'whiteout', x: 36, y: 54, w: 330, h: 18, color: '#ffffff' });
    await compareWith(fileOf(await other()));
    const [written, last] = [comparison.get().a?.doc, comparison.get().b?.doc];
    expect(written).not.toBe(own());
    closeComparison();
    expect(gone).toEqual([b, last, written]);
  });

  it('is let go of as well when the view is closed before all of it was compared', async () => {
    const gone = letGo();
    openComparison();
    const running = compareWith(fileOf(await other()));
    await vi.waitFor(() => expect(comparison.get().doing).toBe('Reading the pages'), { interval: 1 });
    closeComparison();
    await running;
    expect(gone).toHaveLength(1);
    expect(gone[0]).not.toBe(own());
    expect(comparison.get()).toEqual(NOTHING_COMPARED);
  });

  it('is let go of with all that was written for it, also when the view is closed while that is still being written', async () => {
    added({ type: 'redact', x: 36, y: 54, w: 330, h: 18 });
    // The other file is the first that is opened. Then come those that are written: the open document, the same without its
    // redactions, and whatever the exporter opens to write them.
    let wasClosed = true;
    let last = 1;
    while (wasClosed) {
      last += 1;
      const gone = letGo();
      const opened: Promise<PDFDocumentProxy>[] = [];
      const file = fileOf(await other());
      openings.heard = task => {
        opened.push(task);
        if (opened.length === last) closeComparison();
      };
      openComparison();
      await compareWith(file);
      openings.heard = null;
      wasClosed = opened.length >= last;
      if (!wasClosed) closeComparison();
      expect(comparison.get()).toEqual(NOTHING_COMPARED);
      expect(new Set(gone)).toEqual(new Set(await Promise.all(opened)));
      vi.restoreAllMocks();
    }
    // The other file and the two that were written, at the least.
    expect(last).toBeGreaterThan(3);
  });

  it('is not compared in the next view, when the one it was chosen in was closed while it was opened', async () => {
    const files = [fileOf(await other()), await locked(), new File(['hello'], 'notes.txt')];
    for (const file of files) {
      const gone = letGo();
      openComparison();
      const running = compareWith(file);
      closeComparison();
      openComparison();
      await running;
      expect(comparison.get()).toEqual({ ...NOTHING_COMPARED, stage: 'choosing' });
      expect(editor.get().locked).toBeNull();
      expect(gone).toHaveLength(file === files[0] ? 1 : 0);
      vi.restoreAllMocks();
    }
    // And a password that is given for a view that is gone opens nothing.
    openComparison();
    await compareWith(files[1]);
    const { locked: asked } = editor.get();
    closeComparison();
    expect(editor.get().locked).toBeNull();
    openComparison();
    await asked?.open('open sesame');
    expect(comparison.get()).toEqual({ ...NOTHING_COMPARED, stage: 'choosing' });
  });

  it('leaves none of its pictures with the pages that were drawn, nor with those of the open document', async () => {
    const sheet = (red: number) => (page: PDFPage) => page.drawRectangle({ x: 60, y: 60, width: 200, height: 90, color: rgb(red, 0, 0) });
    await openBytes(await pdf([[], []], (page, i) => i === 1 && sheet(0)(page)));
    const last = new Map<object, string>();
    const { prototype } = (await own().getPage(1)).constructor as { prototype: PDFPageProxy };
    const { render, cleanup } = prototype;
    vi.spyOn(prototype, 'render').mockImplementation(function (this: PDFPageProxy, given) {
      last.set(this, 'drawn');
      return render.call(this, given);
    });
    vi.spyOn(prototype, 'cleanup').mockImplementation(function (this: PDFPageProxy) {
      last.set(this, 'let go of');
      return cleanup.call(this);
    });
    openComparison();
    await compareWith(fileOf(await pdf([[]])));
    expect(last.size).toBe(3);
    expect([...last.values()]).toEqual(['let go of', 'let go of', 'let go of']);
  });

  it('is not even read when the view was closed while it was opened', async () => {
    const gone = letGo();
    openComparison();
    const running = compareWith(fileOf(await other()));
    closeComparison();
    await running;
    expect(gone).toHaveLength(1);
    expect(comparison.get()).toEqual(NOTHING_COMPARED);
    // And without the view nothing is opened at all.
    await compareWith(fileOf(await other()));
    expect(gone).toHaveLength(1);
  });

  it('goes with the document that it was compared with', async () => {
    openComparison();
    await compareWith(fileOf(await other()));
    const gone = letGo();
    const last = comparison.get().b?.doc;
    compare.onDocumentClosed?.();
    expect(gone).toEqual([last]);
    expect(comparison.get().stage).toBe('closed');
  });
});

describe('what is redacted', () => {
  it('is in nothing that is known of the comparison at any time, nor in the log, nor in what this browser keeps', async () => {
    const [SECRET, name] = [/Marker|Person|98,417/i, 'Marker Person'];
    const written = (last: string) => pdf([rows([`${name} pays 98,417 to the bank on Monday.`, ...LEASE, last])]);
    await openBytes(await written('The keys are left at the door.'));
    const { height } = openDocument.get().pages[0];
    // Over the whole of the first line.
    added({ type: 'redact', x: 36, y: height - 262, w: 330, h: 16 });
    const logged = (['log', 'info', 'warn', 'error', 'debug'] as const).map(kind => vi.spyOn(console, kind).mockImplementation(() => {}));
    const keys = await libraryKeys();
    const said: string[] = [];
    const kinds = new Set<string>();
    /** Every text in it but those of the two files themselves, which are what is shown side by side. */
    const look = (value: unknown, seen = new Set<unknown>()): void => {
      if (typeof value === 'string') said.push(value);
      if (typeof value !== 'object' || !value || seen.has(value)) return;
      seen.add(value);
      kinds.add(value.constructor.name);
      for (const [key, inner] of Object.entries(value)) if (key !== 'doc') look(inner, seen);
    };
    openComparison();
    const stop = useComparison.subscribe(state => look(state));
    await compareWith(fileOf(await written(`${name.toUpperCase()} has the keys, and 98,417 as well.`), 'other.pdf'));
    stop();
    const { pairs, changes, notes, stage } = comparison.get();
    expect(stage).toBe('done');
    for (const later of ['a', 'b'] as const) said.push(asText(inWords({ pairs, changes, notes, later }), { earlier: 'one', later: 'other', missing: [] }));
    expect(said.join('\n')).toContain('“[redacted] has the keys, and [redacted] as well');
    expect(said.filter(text => SECRET.test(text))).toEqual([]);
    expect([...kinds].toSorted()).toEqual(['Array', 'Object']);
    expect(logged.flatMap(({ mock }) => mock.calls.flat()).filter(value => SECRET.test(String(value)))).toEqual([]);
    expect(await libraryKeys()).toEqual(keys);
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toMatch(SECRET);
  });
});

describe('a file that does not open', () => {
  it('asks for its password until it is the right one', async () => {
    openComparison();
    const file = await locked();
    await compareWith(file);
    expect(editor.get().locked).toMatchObject({ file, wrongPassword: false });
    await editor.get().locked?.open('no');
    expect(editor.get().locked).toMatchObject({ file, wrongPassword: true });
    await editor.get().locked?.open('open sesame');
    expect(editor.get().locked).toBeNull();
    expect(comparison.get()).toMatchObject({ stage: 'done', fault: null });
    expect(comparison.get().changes).toHaveLength(2);
  });

  it('asks for no password once another file is being compared, and closes a question that comes too late', async () => {
    const [plain, file] = [fileOf(await other()), await locked()];
    openComparison();
    // The one that needs a password is dropped while the first is still being opened.
    await Promise.all([compareWith(plain), compareWith(file)]);
    expect(editor.get().locked).toBeNull();
    expect(comparison.get()).toMatchObject({ stage: 'done', b: { name: 'letter' } });

    chooseAnother();
    await compareWith(file);
    const { locked: asked } = editor.get();
    expect(asked).toMatchObject({ file });
    const gone = letGo();
    await Promise.all([compareWith(plain), asked?.open('open sesame')]);
    expect(editor.get().locked).toBeNull();
    expect(comparison.get().stage).toBe('done');
    // One of the two was opened for nothing.
    expect(gone).toHaveLength(1);

    chooseAnother();
    await compareWith(file);
    expect(editor.get().locked).toMatchObject({ file });
    chooseAnother();
    expect(editor.get().locked).toBeNull();
  });

  it('says what to do when it is no PDF, and forgets that with the next one', async () => {
    openComparison();
    await compareWith(new File(['hello'], 'notes.txt'));
    expect(comparison.get()).toMatchObject({ stage: 'choosing', fault: 'That file could not be read as a PDF. Choose another one.' });
    await compareWith(fileOf(await other()));
    expect(comparison.get()).toMatchObject({ stage: 'done', fault: null });
  });

  it('says so when the two could not be compared, and lets go of them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = letGo();
    openComparison();
    vi.spyOn(own(), 'getPage').mockRejectedValue(new Error('gone'));
    await compareWith(fileOf(await other()));
    expect(comparison.get()).toMatchObject({
      stage: 'choosing',
      fault: 'The two could not be compared. Try again, or choose another PDF.',
      changes: [],
      b: null,
    });
    expect(gone).toHaveLength(1);
    expect(log).toHaveBeenCalledOnce();
  });

  it('compares the words of a page that cannot be drawn, and says that it was only them', async () => {
    openComparison();
    const doc = own();
    const { getPage } = doc;
    vi.spyOn(doc, 'getPage').mockImplementation(async index => {
      const page = await getPage.call(doc, index);
      vi.spyOn(page, 'render').mockImplementation(() => {
        throw new Error('no picture');
      });
      return page;
    });
    await compareWith(fileOf(await other()));
    expect(comparison.get().changes).toHaveLength(2);
    expect(comparison.get().notes).toEqual([{ row: 0, kind: 'undrawn', side: 'a' }]);
  });

  it('goes on with the other pages when one without words cannot be drawn', async () => {
    const drawn = (red: number) =>
      pdf([rows(LEASE), [['iv', 40, 250]]], (page, i) => i && page.drawRectangle({ x: 60, y: 60, width: 200, height: 90, color: rgb(red, 0, 0) }));
    await openBytes(await drawn(0));
    openComparison();
    const doc = own();
    const { getPage } = doc;
    vi.spyOn(doc, 'getPage').mockImplementation(async index => {
      const page = await getPage.call(doc, index);
      if (index === 2)
        vi.spyOn(page, 'render').mockImplementation(() => {
          throw new Error('no picture');
        });
      return page;
    });
    await compareWith(fileOf(await drawn(1)));
    expect(comparison.get()).toMatchObject({
      stage: 'done',
      pairs: [
        { a: 0, b: 0 },
        { a: 1, b: 1 },
      ],
      notes: [{ row: 1, kind: 'undrawn', side: 'a' }],
    });
  });
});

describe('going through what was found', () => {
  it('goes from one to the next and stops at the ends', async () => {
    openComparison();
    stepBy(1);
    expect(comparison.get().current).toBeNull();
    await compareWith(fileOf(await other()));
    const [first, last] = comparison.get().changes.map(({ id }) => id);
    const steps = ([1, 1, 1, -1, -1] as const).map(by => {
      stepBy(by);
      return comparison.get().current;
    });
    expect(steps).toEqual([first, last, last, first, first]);
    goTo(first);
    // The same one again is gone to again.
    expect(comparison.get().went).toBe(6);
  });

  it('reads the two the other way round without comparing them again', async () => {
    openComparison();
    await compareWith(fileOf(await other()));
    const { changes } = comparison.get();
    swapSides();
    expect(comparison.get()).toMatchObject({ later: 'b', stage: 'done' });
    expect(comparison.get().changes).toBe(changes);
    swapSides();
    expect(comparison.get().later).toBe('a');
  });
});
