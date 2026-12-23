////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFName, PDFRef, PDFString, type PDFObject, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate, annotationsIn, commentsIn, textIn, withPopup } from '../../../test/comments';
import { blankPages, freshEditor } from '../../../test/editor';
import { drawnPage, installEngine, openBytes } from '../../../test/engine';
import { contains, element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, openDocument } from '../../document';
import { buildPdf, exportStateOf } from '../../export';
import { giveName } from '../../markup';
import { addElement, type ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answer, conversationsNow, judge, readAllComments, removeConversation, removeReply, reword } from '../application/comments';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  freshEditor();
  installEngine();
});

const DATE = PDFString.of("D:20260105093000+01'00'");

/** Two pages. Sam put down a note and marked a word on the first, and Kim answered the note. */
const discussed = async (more?: (doc: PDFDocument, first: PDFPage, second: PDFPage) => unknown) => {
  const doc = await PDFDocument.create();
  const [first, second] = [doc.addPage([400, 300]), doc.addPage([400, 300])];
  for (const page of [first, second]) page.drawText('The words of the page', { x: 50, y: 150, size: 12 });
  const note = annotate(first, {
    Subtype: 'Text',
    T: 'Sam',
    Contents: 'NOTEWORD',
    RC: 'NOTERICH',
    NM: 'n1',
    M: DATE,
    CreationDate: DATE,
    C: [1, 0.5, 0],
    Private: 'KEPTKEY',
  });
  withPopup(first, note, { Contents: 'NOTEPOPUP' });
  const reply = annotate(first, { Subtype: 'Text', T: 'Kim', Contents: 'REPLYWORD', IRT: note, RT: 'R', F: 30, M: DATE });
  const mark = annotate(first, {
    Subtype: 'Highlight',
    T: 'Sam',
    Contents: 'MARKWORD',
    Rect: [50, 148, 80, 162],
    QuadPoints: [50, 162, 80, 162, 50, 148, 80, 148],
    C: [1, 1, 0],
    F: 4,
  });
  more?.(doc, first, second);
  return { bytes: await doc.save(), refs: { note, reply, mark } };
};

const open = async (bytes: Uint8Array) => {
  await openBytes(bytes);
  await readAllComments();
};
const saying = (text: string) => conversationsNow().find(one => one.text === text)!;
const file = (options: ExportOptions = {}) => buildPdf(exportStateOf(), options);
const redact = (page: number, box = { x: 40, y: 130, w: 200, h: 30 }) =>
  addElement(element({ id: 900 + page, type: 'redact', pageId: openDocument.get().pages[page].id, ...box }), { select: false });
const words = async (bytes: Uint8Array, page = 0) => (await commentsIn(bytes, page)).map(({ text }) => text);
const isIn = (bytes: Uint8Array, ...some: string[]) => some.filter(word => contains(bytes, word));
const ALL = ['NOTEWORD', 'NOTERICH', 'NOTEPOPUP', 'REPLYWORD', 'MARKWORD'];

/** Everything an annotation says, but for which objects it names: those have other numbers in another file. */
const plain = (dict: PDFDict): string => dict.toString().replace(/\d+ 0 R/g, 'R');

describe('comments that nobody touched', () => {
  it('come out as they went in, while something is said beside them', async () => {
    const { bytes } = await discussed();
    await open(bytes);
    const before = (await annotationsIn(bytes)).map(plain);
    expect((await annotationsIn(await file())).map(plain)).toEqual(before);

    giveName('Ada');
    answer(saying('NOTEWORD'), 'Agreed');
    judge(saying('NOTEWORD'), 'Completed');
    const after = (await annotationsIn(await file())).map(plain);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(before.length + 2);
  });
});

describe('what is said to a comment of the file', () => {
  it('is an answer that names it, and a state that does, as the standard has them', async () => {
    const { bytes, refs } = await discussed();
    await open(bytes);
    giveName('Ada Żak');
    answer(saying('NOTEWORD'), 'Zgoda, zrobię (to)');
    judge(saying('NOTEWORD'), 'Completed');
    const [reply, state] = (await annotationsIn(await file())).slice(-2);
    for (const one of [reply, state]) {
      expect(one.get(PDFName.of('IRT'))).toEqual(refs.note);
      expect([textIn(one, 'Subtype'), textIn(one, 'RT'), textIn(one, 'F'), textIn(one, 'T')]).toEqual(['/Text', '/R', '30', 'Ada Żak']);
      expect(textIn(one, 'M')).toMatch(/^D:\d{14}Z$/);
      expect(textIn(one, 'Rect')).toBe('[ 50 200 70 220 ]');
    }
    expect(textIn(reply, 'Contents')).toBe('Zgoda, zrobię (to)');
    expect([textIn(state, 'State'), textIn(state, 'StateModel'), textIn(state, 'Contents')]).toEqual(['Completed', 'Review', 'Completed set by Ada Żak']);
    expect(textIn(reply, 'NM')).not.toBe(textIn(state, 'NM'));
  });

  it('is read again with the thread that it belongs to', async () => {
    await open((await discussed()).bytes);
    giveName('Ada');
    answer(saying('NOTEWORD'), 'Agreed');
    judge(saying('NOTEWORD'), 'Completed');
    await open(await file());
    expect(saying('NOTEWORD')).toMatchObject({ state: 'Completed', stateBy: 'Ada', author: 'Sam', isOwn: false });
    expect(saying('NOTEWORD').replies.map(({ author, text, isOwn }) => [author, text, isOwn])).toEqual([
      ['Kim', 'REPLYWORD', false],
      ['Ada', 'Agreed', true],
    ]);
  });

  it('answers what the same person said of it before, when they change their mind', async () => {
    await open((await discussed()).bytes);
    giveName('Ada');
    judge(saying('NOTEWORD'), 'Completed');
    await open(await file());
    judge(saying('NOTEWORD'), 'None');
    const bytes = await file();
    const all = await annotationsIn(bytes);
    const doc = await PDFDocument.load(bytes);
    const states = all.filter(dict => dict.has(PDFName.of('State')));
    expect(states.map(dict => textIn(dict, 'State'))).toEqual(['Completed', 'None']);
    expect(textIn(doc.context.lookup(states[1].get(PDFName.of('IRT')), PDFDict), 'State')).toBe('Completed');
    await open(bytes);
    expect(saying('NOTEWORD').state).toBe('None');
  });

  it('may be said to one that is no object of its own', async () => {
    const { bytes } = await discussed((doc, first) => {
      first.node.Annots()?.push(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [10, 10, 30, 30], Contents: PDFString.of('INLIST') }));
    });
    await open(bytes);
    answer(saying('INLIST'), 'Seen');
    await open(await file());
    expect(saying('INLIST').replies.map(({ text }) => text)).toEqual(['Seen']);
  });
});

describe('a comment of the file that is removed', () => {
  it('is gone from the bytes with its answers, its window and its rich words, and no other is', async () => {
    const { bytes } = await discussed();
    await open(bytes);
    removeConversation(saying('NOTEWORD'));
    const kept = await file();
    expect(isIn(kept, ...ALL)).toEqual(['MARKWORD']);
    expect(await words(kept)).toEqual(['MARKWORD']);
    // The same when the page goes into a new file.
    expect(isIn(await file({ pageIds: [openDocument.get().pages[0].id] }), ...ALL)).toEqual(['MARKWORD']);
    openDocument.get().undo();
    expect(isIn(await file(), ...ALL)).toEqual(ALL);
  });

  it('is gone from what the file says to a screen reader too', async () => {
    const { bytes } = await discussed((doc, first) => {
      const [note] = first.node.Annots()!.asArray() as PDFRef[];
      const about = (kids: unknown, value: Record<string, unknown>) => doc.context.register(doc.context.obj({ S: 'Annot', K: kids, ...value } as never));
      const object = { Type: 'OBJR', Obj: note };
      const tree = doc.context.obj({
        Type: 'StructTreeRoot',
        K: [
          about([object], { Alt: PDFString.of('TREEWORD') }),
          about([object, 0], { Alt: PDFString.of('BOTHWORD') }),
          about(3, { Alt: PDFString.of('FIGUREWORD') }),
        ],
      } as never);
      doc.catalog.set(PDFName.of('StructTreeRoot'), doc.context.register(tree));
    });
    await open(bytes);
    removeConversation(saying('NOTEWORD'));
    const out = await file();
    expect(isIn(out, ...ALL, 'TREEWORD', 'BOTHWORD', 'FIGUREWORD')).toEqual(['MARKWORD', 'BOTHWORD', 'FIGUREWORD']);
    expect(everything(out)).not.toContain('OBJR');
  });

  it('takes its picture along, and is not drawn in the file', async () => {
    const { bytes } = await discussed((doc, first) => {
      const look = doc.context.register(doc.context.stream('1 0 0 rg 0 0 40 40 re f % LOOKWORD', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40] }));
      annotate(first, { Subtype: 'Stamp', Contents: 'STAMPED', Rect: [300, 20, 340, 60], AP: { N: look }, F: 4 });
    });
    await open(bytes);
    expect((await drawnPage(await file())).at(320, 260)).toBe('#ff0000');
    removeConversation(saying('STAMPED'));
    const out = await file();
    expect((await drawnPage(out)).at(320, 260)).toBe('#ffffff');
    expect(isIn(out, 'STAMPED', 'LOOKWORD')).toEqual([]);
  });

  it('may be an answer by itself: what was answered to it is said to the comment, and what became of it is gone', async () => {
    const { bytes } = await discussed((_doc, first) => {
      const reply = first.node.Annots()!.get(2) as PDFRef;
      annotate(first, { Subtype: 'Text', T: 'Sam', Contents: 'SECONDREPLY', IRT: reply, F: 30 });
      const state = annotate(first, { Subtype: 'Text', T: 'Sam', Contents: 'STATEWORD', IRT: reply, State: PDFString.of('Rejected'), F: 30 });
      annotate(first, { Subtype: 'Text', T: 'Sam', Contents: 'NEXTSTATE', IRT: state, State: PDFString.of('None'), F: 30 });
    });
    await open(bytes);
    const note = saying('NOTEWORD');
    expect(note.replies.map(({ text }) => text)).toEqual(['SECONDREPLY', 'REPLYWORD']);
    removeReply(
      note,
      note.replies.find(({ text }) => text === 'REPLYWORD')!,
    );
    const out = await file();
    expect(isIn(out, 'REPLYWORD', 'STATEWORD', 'NEXTSTATE')).toEqual([]);
    await open(out);
    expect(saying('NOTEWORD').replies.map(({ text }) => text)).toEqual(['SECONDREPLY']);
  });

  it('is not written with what was answered to it here', async () => {
    await open((await discussed()).bytes);
    answer(saying('NOTEWORD'), 'MYANSWER');
    removeConversation(saying('NOTEWORD'));
    expect(isIn(await file(), 'MYANSWER', ...ALL)).toEqual(['MARKWORD']);
  });
});

describe('one’s own comment in a file that was opened again', () => {
  it('has the new words and none of the old, in its rich text, its window and its picture', async () => {
    const { bytes } = await discussed((doc, first) => {
      const Font = { F1: doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })) };
      const look = doc.context.register(
        doc.context.stream('BT /F1 9 Tf (DRAWNWORD) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40], Resources: { Font } }),
      );
      doc.context.lookup(first.node.Annots()!.get(0), PDFDict).set(PDFName.of('AP'), doc.context.obj({ N: look }));
    });
    await open(bytes);
    giveName('Sam');
    const note = saying('NOTEWORD');
    expect(note.isOwn).toBe(true);
    reword(note, note, 'New words');
    const out = await file();
    expect(isIn(out, ...ALL, 'DRAWNWORD')).toEqual(['REPLYWORD', 'MARKWORD']);
    const [first] = await annotationsIn(out);
    expect([textIn(first, 'Contents'), textIn(first, 'T'), textIn(first, 'Private')]).toEqual(['New words', 'Sam', 'KEPTKEY']);
    expect(textIn(first, 'M')).toMatch(/Z$/);
    expect(textIn(first, 'CreationDate')).toBe(DATE.asString());
  });

  it('has no picture that may have the old words in it, written with the letters of its page', async () => {
    const { bytes } = await discussed((doc, first) => {
      const look = doc.context.register(doc.context.stream('BT /F1 9 Tf (DRAWNWORD) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40] }));
      doc.context.lookup(first.node.Annots()!.get(0), PDFDict).set(PDFName.of('AP'), doc.context.obj({ N: look }));
    });
    await open(bytes);
    giveName('Sam');
    reword(saying('NOTEWORD'), saying('NOTEWORD'), 'New words');
    expect(isIn(await file(), 'NOTEWORD', 'DRAWNWORD')).toEqual([]);
  });

  it('keeps a picture that has no words in it', async () => {
    const { bytes } = await discussed((doc, first) => {
      const look = doc.context.register(
        doc.context.stream('1 0 0 rg 0 0 20 20 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 20, 20], Resources: {} }),
      );
      doc.context.lookup(first.node.Annots()!.get(0), PDFDict).set(PDFName.of('AP'), doc.context.obj({ N: look }));
    });
    await open(bytes);
    giveName('Sam');
    reword(saying('NOTEWORD'), saying('NOTEWORD'), 'New words');
    expect((await drawnPage(await file())).at(60, 90)).toBe('#ff0000');
  });
});

describe('a file with a redaction in it', () => {
  const secretive = (_doc: PDFDocument, _first: PDFPage, second: PDFPage) => {
    const note = annotate(second, { Subtype: 'Text', T: 'SECRETAUTHOR', Contents: 'SECRETNOTE', RC: 'SECRETRICH' });
    withPopup(second, note, { Contents: 'SECRETPOPUP' });
    annotate(second, { Subtype: 'Text', T: 'SECRETAUTHOR', Contents: 'SECRETREPLY', IRT: note });
    annotate(second, { Subtype: 'Highlight', Contents: 'SECRETMARK', Rect: [50, 148, 80, 162], QuadPoints: [50, 162, 80, 162, 50, 148, 80, 148] });
  };
  const SECRETS = ['SECRETAUTHOR', 'SECRETNOTE', 'SECRETRICH', 'SECRETPOPUP', 'SECRETREPLY', 'SECRETMARK'];

  it('has nothing of the comments that came with the redacted page, whatever is asked for', async () => {
    const { bytes } = await discussed(secretive);
    await open(bytes);
    answer(saying('SECRETNOTE'), 'SECRETANSWER');
    redact(1);
    for (const comments of [undefined, 'all', 'own', 'none'] as const) {
      const out = await file({ comments });
      expect(isIn(out, ...SECRETS, 'SECRETANSWER'), String(comments)).toEqual([]);
      expect(await words(out, 1)).toEqual([]);
    }
  });

  it('has the words of the comments on its other pages only when somebody asks for them', async () => {
    const { bytes } = await discussed((_doc, first) => withPopup(first, first.node.Annots()!.get(3) as PDFRef, { Contents: 'MARKPOPUP' }));
    await open(bytes);
    redact(1);
    const out = await file();
    expect(isIn(out, ...ALL, 'MARKPOPUP', 'Sam', 'Kim')).toEqual([]);
    // The mark is part of how the page looks.
    expect((await commentsIn(out)).map(({ subtype, text, author }) => [subtype, text, author])).toEqual([['Highlight', '', '']]);
    expect(isIn(await file({ comments: 'all' }), ...ALL)).toEqual(['NOTEWORD', 'NOTERICH', 'REPLYWORD', 'MARKWORD']);
  });

  it('keeps what was said here, to a comment that has no words any more', async () => {
    await open((await discussed()).bytes);
    giveName('Ada');
    answer(saying('NOTEWORD'), 'Agreed');
    judge(saying('MARKWORD'), 'Completed');
    redact(1);
    const out = await file();
    expect(isIn(out, ...ALL, 'Sam', 'Kim')).toEqual([]);
    await open(out);
    expect(conversationsNow().map(({ kind, text, state, replies }) => [kind, text, state, replies.map(reply => reply.text)])).toEqual([
      ['Note', '', 'None', ['Agreed']],
      ['Highlight', '', 'Completed', []],
    ]);
  });

  it('keeps an own comment beside the redaction, and nothing of one that it touches', async () => {
    await open((await discussed()).bytes);
    const [, { id: pageId }] = openDocument.get().pages;
    const mark = (id: number, x: number, text: string) =>
      addElement(
        element({
          id,
          type: 'highlight',
          pageId,
          x,
          y: 140,
          w: 30,
          h: 14,
          color: '#fde047',
          comment: { text, at: 1, name: `c${id}`, replies: [{ name: `r${id}`, text: `${text}REPLY`, at: 2 }] },
        }),
      );
    mark(1, 60, 'TOUCHED');
    mark(2, 300, 'BESIDE');
    redact(1);
    const out = await file();
    expect(isIn(out, 'TOUCHED', 'TOUCHEDREPLY')).toEqual([]);
    expect(await words(out, 1)).toEqual(['BESIDE', 'BESIDEREPLY']);
  });
});

describe('a file without comments', () => {
  it('has no notes and no words, and still its marks, from the document and from here', async () => {
    const { bytes } = await discussed((_doc, first) => withPopup(first, first.node.Annots()!.get(3) as PDFRef, { Contents: 'MARKPOPUP' }));
    await open(bytes);
    giveName('Ada');
    answer(saying('MARKWORD'), 'Agreed');
    const [{ id: pageId }] = openDocument.get().pages;
    addElement(element({ id: 1, type: 'note', pageId, x: 10, y: 10, text: 'OWNNOTE', color: '#fde047' }));
    addElement(element({ id: 2, type: 'highlight', pageId, x: 300, y: 200, w: 40, h: 20, color: '#00ff00', comment: { text: 'OWNMARK', at: 1 } }));
    const out = await file({ comments: 'none' });
    expect(isIn(out, ...ALL, 'MARKPOPUP', 'OWNNOTE', 'OWNMARK', 'Agreed', 'Ada', 'Sam')).toEqual([]);
    expect((await commentsIn(out)).map(({ subtype }) => subtype)).toEqual(['Highlight']);
    expect((await drawnPage(out)).at(320, 210)).toBe('#8dff8d');
  });
});

/** An empty page after the others, so that a new file is made and the document goes into it whole. */
const addPage = () => {
  const { pages } = openDocument.get();
  openDocument.set({ pages: [...pages, { ...blankPages(1)[0], id: 'blank' }] });
};
/** The same with a redaction on it, so that nothing of the document itself is a picture. */
const redactElsewhere = () => {
  addPage();
  redact(openDocument.get().pages.length - 1);
};
/** Says something to this comment, so that it is kept when the words of the others are left out. */
const holdOnTo = (...texts: string[]) => texts.forEach(text => answer(saying(text), `To ${text.length}`));

describe('a page that leads to another one', () => {
  const leading = (_doc: PDFDocument, first: PDFPage, second: PDFPage) => {
    annotate(first, { Subtype: 'Link', Dest: [second.ref, PDFName.of('Fit')] });
    annotate(second, { Subtype: 'Text', T: 'Sam', Contents: 'SECRETWORD' });
  };
  const openTwice = async () => {
    await open((await discussed(leading)).bytes);
    const { pages } = openDocument.get();
    openDocument.set({ pages: [...pages, { ...pages[0], id: 'again' }] });
  };

  it('brings no second copy of it, with a comment that was removed there', async () => {
    await open((await discussed(leading)).bytes);
    addPage();
    removeConversation(saying('SECRETWORD'));
    expect(isIn(await file(), 'SECRETWORD', 'NOTEWORD')).toEqual(['NOTEWORD']);
  });

  it('brings none when it is there twice in its own file', async () => {
    await openTwice();
    removeConversation(saying('SECRETWORD'));
    expect(isIn(await file(), 'SECRETWORD', 'NOTEWORD')).toEqual(['NOTEWORD']);
  });

  it('brings none into a file without comments, or beside a redaction in another file', async () => {
    await openTwice();
    addPage();
    expect(isIn(await file({ comments: 'none' }), 'SECRETWORD', ...ALL)).toEqual([]);
    redact(3);
    expect(isIn(await file(), 'SECRETWORD', ...ALL)).toEqual([]);
  });
});

describe('what a comment has besides its words', () => {
  const withLoosePopup = (_doc: PDFDocument, first: PDFPage) => {
    const note = annotate(first, { Subtype: 'Text', T: 'Sam', Contents: 'SECONDNOTE' });
    // It names the comment, and the comment does not name it.
    annotate(first, { Subtype: 'Popup', Parent: note, Contents: 'LOOSEWORD', RC: 'LOOSERICH' });
  };

  it('is a window that it does not name, whose words go with its own', async () => {
    const { bytes } = await discussed(withLoosePopup);
    await open(bytes);
    giveName('Sam');
    const note = saying('SECONDNOTE');
    reword(note, note, 'New words');
    const changed = await file();
    expect(isIn(changed, 'SECONDNOTE', 'LOOSEWORD', 'LOOSERICH')).toEqual([]);
    expect((await annotationsIn(changed)).filter(dict => textIn(dict, 'Subtype') === '/Popup')).toHaveLength(2);

    await open(bytes);
    holdOnTo('SECONDNOTE');
    redactElsewhere();
    expect(isIn(await file(), 'SECONDNOTE', 'LOOSEWORD', 'LOOSERICH')).toEqual([]);
  });

  it('is a drawing that spells them out, of a note that is there only to be answered', async () => {
    const { bytes } = await discussed((doc, first) => {
      const Font = { F1: doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' })) };
      const look = doc.context.register(
        doc.context.stream('BT /F1 9 Tf (DRAWNWORD) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 40], Resources: { Font } }),
      );
      doc.context.lookup(first.node.Annots()!.get(0), PDFDict).set(PDFName.of('AP'), doc.context.obj({ N: look }));
    });
    await open(bytes);
    holdOnTo('NOTEWORD');
    redactElsewhere();
    const out = await file();
    expect(isIn(out, 'NOTEWORD', 'DRAWNWORD')).toEqual([]);
    await open(out);
    expect(conversationsNow().find(({ kind }) => kind === 'Note')).toMatchObject({ text: '', replies: [{ text: 'To 8' }] });
  });

  it('is a file or a recording, which goes with it', async () => {
    const { bytes } = await discussed((doc, first) => {
      const { context } = doc;
      const inside = context.register(context.stream('FILEWORD', { Type: 'EmbeddedFile' }));
      const files = { Type: 'Filespec', F: PDFString.of('FILENAME.txt'), EF: { F: inside } };
      const sound = context.register(context.stream('SOUNDWORD', { Type: 'Sound', R: 8000 }));
      annotate(first, { Subtype: 'FileAttachment', Contents: 'ATTACHED', FS: files, Name: 'PushPin' });
      annotate(first, { Subtype: 'FileAttachment', Contents: 'ANSWERED', FS: files, Name: 'PushPin' });
      annotate(first, { Subtype: 'Sound', Contents: 'SPOKEN', Sound: sound, Name: 'Mic' });
    });
    const words = ['FILEWORD', 'FILENAME', 'SOUNDWORD', 'ATTACHED', 'ANSWERED', 'SPOKEN'];
    await open(bytes);
    expect(isIn(await file(), ...words)).toEqual(words);
    expect(isIn(await file({ comments: 'none' }), ...words)).toEqual([]);
    holdOnTo('ANSWERED');
    redactElsewhere();
    const out = await file();
    expect(isIn(out, ...words)).toEqual([]);
    // What was said here has a note to hold on to.
    await open(out);
    expect(conversationsNow().map(({ kind, replies }) => [kind, replies.map(({ text }) => text)])).toEqual([
      ['Note', ['To 8']],
      ['Highlight', []],
    ]);
  });

  it('is of a kind that few programs have', async () => {
    await open((await discussed((_doc, first) => annotate(first, { Subtype: 'Projection', Contents: 'PROJECTED' }))).bytes);
    expect(isIn(await file({ comments: 'none' }), 'PROJECTED')).toEqual([]);
    removeConversation(saying('PROJECTED'));
    expect(isIn(await file(), 'PROJECTED', 'NOTEWORD')).toEqual(['NOTEWORD']);
  });
});

describe('a part of a document with a redaction in it', () => {
  it('has the words of the original only when somebody asks for them, also without the redacted page', async () => {
    await open((await discussed()).bytes);
    redact(1);
    const pageIds = [openDocument.get().pages[0].id];
    expect(isIn(await file({ pageIds }), ...ALL)).toEqual([]);
    expect(isIn(await file({ pageIds, comments: 'all' }), 'NOTEWORD', 'MARKWORD')).toEqual(['NOTEWORD', 'MARKWORD']);
  });
});

describe('what cannot be in the file', () => {
  const told = async (options: ExportOptions = {}) => {
    const tell = vi.fn();
    const bytes = await file({ ...options, tell });
    return { bytes, notes: tell.mock.calls };
  };
  const secondHas = (value: Record<string, unknown>) => (_doc: PDFDocument, _first: PDFPage, second: PDFPage) =>
    annotate(second, { Subtype: 'Text', T: 'Sam', Contents: 'THEIRS', ...value });
  const MISSED = [[expect.stringMatching(/could not be found/), true]];

  it('is what was said here to the comments of a page that is a picture, and it is told', async () => {
    await open((await discussed(secondHas({}))).bytes);
    redact(1);
    expect((await told()).notes).toEqual([]);
    answer(saying('THEIRS'), 'MYANSWER');
    const lost = [
      ['Not in the file: what you said to the comments that came with a redacted page. To keep it, write it as a note beside the redaction.', true],
    ];
    for (const comments of ['all', 'own'] as const) expect((await told({ comments })).notes).toEqual(lost);
    // Without comments is without these, and a page that is not in the file has none in it.
    expect((await told({ comments: 'none' })).notes).toEqual([]);
    expect((await told({ pageIds: [openDocument.get().pages[0].id] })).notes).toEqual([]);
    // What was said to a comment that was removed after that is not missed.
    removeConversation(saying('THEIRS'));
    expect((await told()).notes).toEqual([]);
  });

  it('is an own comment that a later redaction lies over, and it is told', async () => {
    await open((await discussed()).bytes);
    const [, { id: pageId }] = openDocument.get().pages;
    const box = { pageId, y: 140, w: 30, h: 14, color: '#fde047' };
    addElement(element({ id: 1, type: 'highlight', ...box, x: 300, comment: { text: 'BESIDE', at: 1 } }));
    addElement(element({ id: 2, type: 'highlight', ...box, x: 60, comment: { text: ' ', at: 1 } }));
    redact(1);
    expect((await told()).notes).toEqual([]);
    openDocument.set(({ elements }) => ({
      elements: [element({ id: 3, type: 'highlight', ...box, x: 60, comment: { text: 'BENEATH', at: 1 } }), ...elements],
    }));
    const { bytes, notes } = await told();
    expect(isIn(bytes, 'BESIDE', 'BENEATH')).toEqual(['BESIDE']);
    expect(notes).toEqual([
      ['Not in the file: what you wrote in a comment that lies under a redaction. To keep it, write it as a note beside the redaction.', true],
    ]);
    expect((await told({ comments: 'none' })).notes).toEqual([]);
  });

  it('is told once when it is both', async () => {
    await open((await discussed(secondHas({}))).bytes);
    const [, { id: pageId }] = openDocument.get().pages;
    answer(saying('THEIRS'), 'MYANSWER');
    addElement(element({ id: 1, type: 'note', pageId, x: 60, y: 140, text: 'BENEATH', color: '#fde047' }));
    redact(1);
    const { notes } = await told();
    expect(notes).toEqual([[expect.stringMatching(/redacted page, and what you wrote in a comment that lies under a redaction\. To keep it/), true]]);
  });

  it('is nothing only because a comment says nowhere where it is', async () => {
    await open(
      (
        await discussed((doc, _first, second) => {
          const note = annotate(second, { Subtype: 'Text', Contents: 'PLACELESS' });
          doc.context.lookup(note, PDFDict).delete(PDFName.of('Rect'));
        })
      ).bytes,
    );
    answer(saying('PLACELESS'), 'MYANSWER');
    const { bytes, notes } = await told();
    expect(isIn(bytes, 'MYANSWER')).toEqual(['MYANSWER']);
    expect(notes).toEqual([]);
  });

  it('is what was said to a comment that its page cannot take along, and it is told', async () => {
    await open((await discussed((_doc, first) => annotate(first, { Subtype: 'FileAttachment', Contents: 'ATTACHED' }))).bytes);
    const pageIds = [openDocument.get().pages[0].id];
    answer(saying('ATTACHED'), 'MYANSWER');
    expect((await told({ pageIds })).notes).toEqual(MISSED);
    // One that is to be gone and is not there is as it should be.
    removeConversation(saying('ATTACHED'));
    const { bytes, notes } = await told({ pageIds });
    expect(isIn(bytes, 'ATTACHED', 'MYANSWER')).toEqual([]);
    expect(notes).toEqual([]);
  });

  it('is told of whatever its name is, also on a page that has nothing on it', async () => {
    await open((await discussed()).bytes);
    const [first, second] = openDocument.get().pages.map(filePageOf);
    for (const [page, called] of [
      [first, 'direct:Text:0:1/1'],
      [first, '99R'],
      [second, '99R'],
    ]) {
      openDocument.get().setParts({ removedComments: { [page]: [called] }, review: undefined });
      expect((await told()).notes, `${page} ${called}`).toEqual(MISSED);
      openDocument.get().setParts({ removedComments: undefined, review: { [page]: { texts: { [called]: { text: 'a', changed: 1 } } } } });
      expect((await told()).notes, `${page} ${called}`).toEqual(MISSED);
      openDocument.get().setParts({ review: { [page]: { threads: { [called]: { replies: [] } } } } });
      expect((await told()).notes, 'nothing to write').toEqual([]);
    }
  });
});

describe('a comment that is no object of its own', () => {
  /** Two notes in the list of the page, the first of which pdf.js cannot build: its words are where the file says nothing is. */
  const broken = async (first: string, second: string): Promise<Uint8Array> => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    const words = doc.context.register(PDFString.of(first));
    const note = (Contents: PDFObject, x: number) => ({ Type: 'Annot', Subtype: 'Text', Rect: [x, 10, x + 20, 30], Contents });
    page.node.set(PDFName.of('Annots'), doc.context.obj([note(words, 10), note(PDFString.of(second), 50)] as never));
    const text = Buffer.from(await doc.save({ useObjectStreams: false })).toString('latin1');
    const entry = text.indexOf('\n', text.lastIndexOf('xref\n0 ') + 5) + 1 + words.objectNumber * 20;
    return Uint8Array.from(Buffer.from(`${text.slice(0, entry)}0000000003${text.slice(entry + 10)}`, 'latin1'));
  };

  it('is known by what it says, when the page has another that cannot be read', async () => {
    await open(await broken('STAYS', 'REMOVED'));
    expect(conversationsNow().map(({ text }) => text)).toEqual(['REMOVED']);
    removeConversation(saying('REMOVED'));
    const tell = vi.fn();
    expect(isIn(await file({ tell }), 'STAYS', 'REMOVED')).toEqual(['STAYS']);
    expect(tell).not.toHaveBeenCalled();
  });

  it('is left as it is, and told of, when it may be either of two', async () => {
    await open(await broken('THE SAME', 'THE SAME'));
    answer(saying('THE SAME'), 'MYANSWER');
    const tell = vi.fn();
    expect(isIn(await file({ tell }), 'MYANSWER')).toEqual([]);
    expect(tell).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/could not be found/), true);
  });
});
